import { llmService } from '../llm/index.js';
import { agentService } from './agent.service.js';
import { sessionService } from './session.service.js';
import { messageService } from './message.service.js';
import { conversationService } from './conversation.service.js';
import { toolExecutor } from '../executors/tool.executor.js';
import { toolRegistry } from '../executors/tool.registry.js';
import { toolService } from './tool.service.js';
import { skillService } from './skill.service.js';
import { skillExecutor } from '../executors/skill/skill.executor.js';
import { setAgentContext, clearAgentContext } from '../connectors/feishu/context.js';
import { globalMemoryService } from './global-memory.service.js';
import { addMemoryTask } from '../queue/memory.queue.js';
import { embed as embedText } from '../embedding/embedding.service.js';
import { vectorStore } from '../embedding/vector-store.js';
import type { ChatRequest, ChatResponse, AgentConfig } from '../models/agent.types.js';
import type { ToolDefinition, ToolCall } from '../llm/types.js';
import type { ExecutionEvent } from '../models/skill.types.js';
import { writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
const IMAGES_DIR = path.join(UPLOAD_DIR, 'images');

/**
 * 确保 images 目录存在
 */
async function ensureImagesDir(): Promise<string> {
  if (!existsSync(IMAGES_DIR)) {
    await mkdir(IMAGES_DIR, { recursive: true });
  }
  return IMAGES_DIR;
}

/**
 * 将 base64 图片保存为文件
 * @param base64Data - base64 编码的图片数据，格式为 data:image/xxx;base64,...
 * @returns 保存的文件名和 URL
 * @throws 如果图片数据无效或图片太小（可能是占位符）
 */
async function saveBase64Image(base64Data: string): Promise<{ filename: string; url: string }> {
  await ensureImagesDir();
  
  const matches = base64Data.match(/^data:image\/(\w+);base64,(.+)$/);
  if (!matches) {
    throw new Error('Invalid base64 image data: format should be data:image/xxx;base64,...');
  }
  
  const ext = matches[1] === 'svg+xml' ? 'svg' : matches[1];
  const base64Content = matches[2];
  const buffer = Buffer.from(base64Content, 'base64');
  
  // 验证图片大小，小于 500 字节的图片很可能是占位符或无效图片
  const MIN_IMAGE_SIZE = 500;
  if (buffer.length < MIN_IMAGE_SIZE) {
    console.warn(`[saveBase64Image] Image too small (${buffer.length} bytes), likely a placeholder`);
    throw new Error(`Image too small (${buffer.length} bytes). The tool may have returned a placeholder image instead of actual chart. Please check if the tool implementation is correct.`);
  }
  
  const filename = `chart_${Date.now()}.${ext}`;
  const filepath = path.join(IMAGES_DIR, filename);
  
  await writeFile(filepath, buffer);
  console.log(`[saveBase64Image] Saved image: ${filename}, size: ${buffer.length} bytes`);
  
  return {
    filename,
    url: `/uploads/images/${filename}`,
  };
}

export class ChatService {
  async chat(agentId: string, request: ChatRequest): Promise<ChatResponse> {
    console.log('[ChatService] chat called:', { agentId, request });
    
    const agent = await agentService.getById(agentId);
    if (!agent) {
      console.error('[ChatService] Agent not found:', agentId);
      throw new Error(`Agent not found: ${agentId}`);
    }

    if (!(await agentService.isAvailable(agentId))) {
      console.error('[ChatService] Agent not available:', agentId, agent.status);
      throw new Error(`Agent is not available: ${agent.status}`);
    }

    const config = agent.config as unknown as AgentConfig;
    console.log('[ChatService] Agent config:', JSON.stringify(config, null, 2));

    setAgentContext(agentId, { ...config, ...agent } as Record<string, unknown>);

    let session;
    if (request.sessionId) {
      session = await sessionService.getById(request.sessionId);
      if (!session || session.agentId !== agentId) {
        console.error('[ChatService] Invalid session:', request.sessionId);
        throw new Error('Invalid session');
      }
    } else {
      session = await sessionService.create({ agentId });
      console.log('[ChatService] Created session:', session.id);
    }

    await messageService.create({
      sessionId: session.id,
      role: 'user',
      content: request.message,
    });
    console.log('[ChatService] User message saved to session:', session.id);

    const messages = await this.buildMessages(session.id, session.conversationId, config, request.message, request.files, agentId);
    console.log('[ChatService] Built messages:', messages.length);

    // 获取工具定义
    const toolDefinitions = await this.getToolDefinitions(agentId);
    console.log('[ChatService] Tool definitions count:', toolDefinitions.length);

    console.log('[ChatService] Calling LLM provider:', config.model.provider, 'model:', config.model.modelId);
    
    try {
      const response = await llmService.chat(config.model.provider, {
        model: config.model.modelId,
        messages,
        temperature: config.model.temperature,
        maxTokens: config.model.maxTokens,
        tools: toolDefinitions.length > 0 ? toolDefinitions : undefined,
      });

      console.log('[ChatService] LLM response:', response.content?.substring(0, 100));

      const agentMessage = await messageService.create({
        sessionId: session.id,
        role: 'agent',
        content: response.content,
        metadata: {
          model: response.model,
          usage: response.usage,
        },
      });

      return {
        sessionId: session.id,
        messageId: agentMessage.id,
        content: response.content,
        reasoningContent: response.reasoningContent,
        usage: response.usage,
      };
    } catch (error) {
      console.error('[ChatService] LLM error:', error);
      throw error;
    } finally {
      clearAgentContext();
    }
  }

  async *chatStream(agentId: string, request: ChatRequest): AsyncIterable<{
    sessionId: string;
    delta: string;
    reasoningDelta?: string;
    isFinal: boolean;
    messageId?: string;
    progressEvent?: ExecutionEvent;
  }> {
    console.log('[ChatService] chatStream called:', { agentId, request });
    
    const agent = await agentService.getById(agentId);
    if (!agent) {
      throw new Error(`Agent not found: ${agentId}`);
    }

    if (!(await agentService.isAvailable(agentId))) {
      throw new Error(`Agent is not available: ${agent.status}`);
    }

    const config = agent.config as unknown as AgentConfig;
    console.log('[ChatService] Agent config:', JSON.stringify(config, null, 2));
    console.log('[ChatService] Memory config:', JSON.stringify(config.memory, null, 2));

    setAgentContext(agentId, { ...config, ...agent } as Record<string, unknown>);

    let session;
    if (request.sessionId) {
      session = await sessionService.getById(request.sessionId);
      if (!session || session.agentId !== agentId) {
        throw new Error('Invalid session');
      }
    } else {
      session = await sessionService.create({ agentId });
    }

    await messageService.create({
      sessionId: session.id,
      role: 'user',
      content: request.message,
    });

    const messages = await this.buildMessages(session.id, session.conversationId, config, request.message, request.files, agentId);

    let fullContent = '';
    let fullReasoning = '';
    let toolCalls: ToolCall[] | undefined;
    const maxToolRounds = 10;
    let toolRound = 0;

    try {
      const toolDefinitions = await this.getToolDefinitions(agentId);
      console.log('[ChatService] Tool definitions:', toolDefinitions.length, 'tools');

      let shouldContinue = true;
      
      while (shouldContinue && toolRound < maxToolRounds) {
        toolRound++;
        console.log(`[ChatService] Starting round ${toolRound}`);
        
        fullContent = '';
        fullReasoning = '';
        toolCalls = undefined;

        for await (const chunk of llmService.chatStream(config.model.provider, {
          model: config.model.modelId,
          messages,
          temperature: config.model.temperature,
          maxTokens: config.model.maxTokens,
          tools: toolDefinitions.length > 0 ? toolDefinitions : undefined,
        })) {
          fullContent += chunk.delta;
          if (chunk.reasoningDelta) {
            fullReasoning += chunk.reasoningDelta;
          }
          if (chunk.toolCallDeltas) {
            toolCalls = chunk.toolCallDeltas;
          }

          yield {
            sessionId: session.id,
            delta: chunk.delta,
            reasoningDelta: chunk.reasoningDelta,
            isFinal: false,
          };

          if (chunk.isFinal) {
            if (toolCalls && toolCalls.length > 0) {
              console.log(`[ChatService] Round ${toolRound}: Tool calls detected:`, toolCalls.length);

              const progressQueue: ExecutionEvent[] = [];
              let executionDone = false;
              
              const onProgress = (event: ExecutionEvent) => {
                progressQueue.push(event);
              };

              const toolResultsPromise = this.executeToolCalls(toolCalls, agentId, session.id, onProgress)
                .then(results => {
                  executionDone = true;
                  return results;
                });

              while (!executionDone || progressQueue.length > 0) {
                if (progressQueue.length > 0) {
                  const event = progressQueue.shift()!;
                  yield {
                    sessionId: session.id,
                    delta: '',
                    isFinal: false,
                    progressEvent: event,
                  };
                } else {
                  await new Promise(resolve => setTimeout(resolve, 50));
                }
              }
              
              const toolResults = await Promise.resolve(toolResultsPromise);

              const directResult = toolResults.find(r => r.returnDirect);
              if (directResult) {
                console.log(`[ChatService] Round ${toolRound}: Found returnDirect result, returning directly`);
                
                // 清理直接返回结果，移除换行符和其他可能导致 Ollama SDK 报错的字符
                const directContent = this.cleanMessageContent(directResult.result);
                
                const agentMessage = await messageService.create({
                  sessionId: session.id,
                  role: 'agent',
                  content: directContent,
                  metadata: {
                    returnDirect: true,
                  },
                });

                yield {
                  sessionId: session.id,
                  delta: directContent,
                  isFinal: true,
                  messageId: agentMessage.id,
                };
                return;
              }

              // 先添加一次 assistant 消息（包含所有 toolCalls），避免重复添加
              messages.push({
                role: 'assistant',
                content: '',
                toolCalls: toolCalls,
              });

              for (const toolResult of toolResults) {
                console.log(`[ChatService] Tool result for ${toolResult.toolCallId}: ${toolResult.result.substring(0, 200)}`);

                // 清理工具结果，移除换行符和其他可能导致 Ollama SDK 报错的字符
                const cleanedToolResult = this.cleanMessageContent(toolResult.result);

                messages.push({
                  role: 'user',
                  content: cleanedToolResult,
                  toolCallId: toolResult.toolCallId,
                });
              }

              shouldContinue = true;
            } else {
              console.log(`[ChatService] Round ${toolRound}: No tool calls, final response`);
              console.log(`[ChatService] fullContent: "${fullContent.substring(0, 200)}"`);
              shouldContinue = false;
              
              const agentMessage = await messageService.create({
                sessionId: session.id,
                role: 'agent',
                content: fullContent,
                metadata: {
                  reasoningContent: fullReasoning || undefined,
                },
              });

              const sessionWithConv = await sessionService.getById(session.id);
              if (sessionWithConv?.conversationId) {
                const conversation = await conversationService.getById(sessionWithConv.conversationId);
                if (conversation && !conversation.title) {
                  conversationService.generateTitle(sessionWithConv.conversationId).catch(err => {
                    console.error('[ChatService] Failed to generate title:', err);
                  });
                }
              }

              yield {
                sessionId: session.id,
                delta: '',
                isFinal: true,
                messageId: agentMessage.id,
              };
            }
          }
        }
      }

      if (toolRound >= maxToolRounds) {
        console.warn(`[ChatService] Max tool rounds (${maxToolRounds}) reached`);
        yield {
          sessionId: session.id,
          delta: '\n\n[系统提示: 已达到最大工具调用次数限制]',
          isFinal: false,
        };
        
        const agentMessage = await messageService.create({
          sessionId: session.id,
          role: 'agent',
          content: fullContent + '\n\n[系统提示: 已达到最大工具调用次数限制]',
          metadata: {
            reasoningContent: fullReasoning || undefined,
          },
        });

        yield {
          sessionId: session.id,
          delta: '',
          isFinal: true,
          messageId: agentMessage.id,
        };
      }
    } catch (error) {
      console.error('[ChatService] Stream error:', error);
      throw error;
    } finally {
      // 异步触发长期记忆任务（不阻塞）
      if (config.memory?.longTerm?.enabled && fullContent) {
        const recentMessages = messages.slice(-20).map(m => ({
          role: m.role,
          content: m.content,
        }));
        addMemoryTask({
          agentId,
          sessionId: session.id,
          messages: recentMessages,
        }).catch(err => console.error('[ChatService] Failed to queue memory task:', err));
      }

      clearAgentContext();
    }
  }

  private async buildMessages(
    sessionId: string,
    conversationId: string | null,
    config: AgentConfig,
    currentMessage: string,
    files?: Array<{ name: string; path: string }>,
    agentId?: string,
  ): Promise<{ role: 'system' | 'user' | 'assistant'; content: string; toolCalls?: ToolCall[]; toolCallId?: string }[]> {
    const messages: { role: 'system' | 'user' | 'assistant'; content: string; toolCalls?: ToolCall[]; toolCallId?: string }[] = [];

    // 添加文件上下文日志
    if (files && files.length > 0) {
      console.log('[ChatService] Building messages with files:', files.map(f => ({ name: f.name, path: f.path })));
      
      // 验证文件路径是否有效
      for (const file of files) {
        if (!file.path) {
          console.error('[ChatService] Invalid file path for:', file.name);
        }
      }
    }

    if (config.systemPrompt) {
      messages.push({
        role: 'system',
        content: this.cleanMessageContent(config.systemPrompt),
      });
    }

    // 注入全局记忆（规则、品牌资产等，始终加载）
    try {
      const memories = await globalMemoryService.getForAgent(agentId || '');
      if (memories.length > 0) {
        const memoryContent = memories
          .map((m: { name: string; content: string }) => `## ${m.name}\n${m.content}`)
          .join('\n\n');
        messages.push({
          role: 'system',
          content: `以下是你必须遵循的规则和参考信息：\n\n${memoryContent}`,
        });
      }
    } catch {
      // 全局记忆加载失败不影响对话
    }

    // 注入 Agent 长期记忆（历史对话向量化检索）
    if (config.memory?.longTerm?.enabled && agentId) {
      try {
        const queryVector = await embedText([currentMessage]);
        const relevantMemories = await vectorStore.search({
          agentId,
          sourceType: 'conversation',
          embedding: queryVector[0],
          topK: config.memory.longTerm.topK || 5,
          threshold: config.memory.longTerm.threshold || 0.7,
        });

        if (relevantMemories.length > 0) {
          const memoryText = relevantMemories
            .map((m: { createdAt: Date; content: string }) =>
              `[${new Date(m.createdAt).toLocaleDateString()}] ${m.content}`)
            .join('\n');
          messages.push({
            role: 'system',
            content: `以下是你与该用户的相关历史记忆：\n${memoryText}`,
          });
        }
      } catch {
        // 长期记忆检索失败不影响对话
      }
    }

    // 添加文件上下文信息
    if (files && files.length > 0) {
      const validFiles = files.filter(f => f.path);
      
      if (validFiles.length === 0) {
        console.error('[ChatService] No valid files with paths found');
      } else {
        const fileInfo = validFiles.map(f => `- 文件名: ${f.name}, 路径: ${f.path}`).join(' ');
        const fileContext = `用户已上传以下文件，你可以通过文件路径访问这些文件： ${fileInfo} 当需要处理文件时，请使用以下工具： - document_parser: 用于读取和解析文件内容（支持 PDF、Word、Excel、TXT、CSV、JSON 等格式） - file_info: 用于获取文件的基本信息（大小、类型、修改时间等） 使用示例： { "name": "document_parser", "arguments": { "filePath": "文件路径", "parseContent": true } }`;
        
        messages.push({
          role: 'system',
          content: this.cleanMessageContent(fileContext),
        });
        console.log('[ChatService] Added file context for', validFiles.length, 'files');
      }
    }

    if (config.memory?.type && config.memory.type !== 'none' && config.memory.maxHistory) {
      const historyLimit = Math.floor(config.memory.maxHistory / 2);
      console.log(`[ChatService] Memory config: type=${config.memory.type}, maxHistory=${config.memory.maxHistory}, historyLimit=${historyLimit}`);
      
      let history;
      if (conversationId) {
        history = await messageService.getRecentMessagesByConversation(conversationId, historyLimit * 2);
        console.log(`[ChatService] Retrieved ${history.length} history messages from conversation ${conversationId}`);
      } else {
        history = await messageService.getRecentMessages(sessionId, historyLimit * 2);
        console.log(`[ChatService] Retrieved ${history.length} history messages from session ${sessionId}`);
      }

      for (const msg of history) {
        if (msg.role === 'user' || msg.role === 'agent') {
          // 清理消息内容，移除换行符和其他可能导致 Ollama SDK 报错的字符
          const cleanedContent = this.cleanMessageContent(msg.content);
          
          messages.push({
            role: msg.role === 'agent' ? 'assistant' : msg.role,
            content: cleanedContent,
          });
        }
      }
    } else {
      console.log(`[ChatService] Memory disabled or no maxHistory: type=${config.memory?.type}, maxHistory=${config.memory?.maxHistory}`);
    }

    messages.push({
      role: 'user',
      content: this.cleanMessageContent(currentMessage),
    });

    return messages;
  }

  /**
   * 清理消息内容
   * 移除换行符和其他可能导致 Ollama SDK 报错的字符
   */
  private cleanMessageContent(content: string): string {
    if (!content) return '';
    
    let cleaned = content;
    
    // 将换行符替换为空格
    cleaned = cleaned.replace(/\n/g, ' ');
    
    // 将制表符替换为空格
    cleaned = cleaned.replace(/\t/g, ' ');
    
    // 将多个空格替换为单个空格
    cleaned = cleaned.replace(/[ \t]+/g, ' ');
    
    // 移除开头和结尾的空格
    cleaned = cleaned.trim();
    
    return cleaned;
  }

  /**
   * 获取 Agent 可用的 Tool 定义（包括 Tools 和 Skills）
   * function.name 使用工具/技能名称（用户友好），执行时通过名称映射到 ID
   */
  private async getToolDefinitions(agentId: string): Promise<ToolDefinition[]> {
    const agent = await agentService.getById(agentId);
    if (!agent || !agent.config) {
      console.log('[ChatService] getToolDefinitions: No agent or config');
      return [];
    }

    const config = agent.config as unknown as AgentConfig;
    const toolDefinitions: ToolDefinition[] = [];

    if (config.capabilities?.allowedTools) {
      console.log('[ChatService] getToolDefinitions: allowedTools =', config.capabilities.allowedTools);
      
      for (const toolId of config.capabilities.allowedTools) {
        const tool = await toolService.getById(toolId);
        if (!tool) {
          const builtinDef = toolRegistry.getTool(toolId);
          if (builtinDef) {
            console.log(`[ChatService] getToolDefinitions: Adding builtin tool ${toolId}`, {
              name: builtinDef.name,
            });
            toolDefinitions.push({
              type: 'function',
              function: {
                name: builtinDef.name,
                description: builtinDef.description || '',
                parameters: builtinDef.inputSchema || {
                  type: 'object',
                  properties: {},
                  required: [],
                },
              },
            });
          } else {
            console.log(`[ChatService] getToolDefinitions: Tool ${toolId} not found`);
          }
          continue;
        }

        const toolConfig = tool.config as any;
        console.log(`[ChatService] getToolDefinitions: Adding tool ${toolId}`, {
          name: tool.name,
          inputSchema: toolConfig.inputSchema,
        });
        
        toolDefinitions.push({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description || '',
            parameters: toolConfig.inputSchema || {
              type: 'object',
              properties: {},
              required: [],
            },
          },
        });
      }
    }

    if (config.capabilities?.allowedSkills) {
      console.log('[ChatService] getToolDefinitions: allowedSkills =', config.capabilities.allowedSkills);
      
      for (const skillId of config.capabilities.allowedSkills) {
        const skill = await skillService.getById(skillId);
        if (!skill) {
          console.log(`[ChatService] getToolDefinitions: Skill ${skillId} not found`);
          continue;
        }

        const skillConfig = skill.config as any;
        console.log(`[ChatService] getToolDefinitions: Adding skill ${skillId}`, {
          name: skill.name,
          inputSchema: skillConfig?.inputSchema,
        });

        toolDefinitions.push({
          type: 'function',
          function: {
            name: skill.name,
            description: skill.description || `执行技能: ${skill.name}`,
            parameters: skillConfig?.inputSchema || {
              type: 'object',
              properties: {},
              required: [],
            },
          },
        });
      }
    }

    console.log('[ChatService] getToolDefinitions: Returning', toolDefinitions.length, 'tools/skills');
    return toolDefinitions;
  }

  /**
   * 执行 Tool/Skill 调用
   * 通过名称映射到 ID，使用 ID 执行
   */
  private async executeToolCalls(
    toolCalls: ToolCall[],
    agentId: string,
    sessionId: string,
    onProgress?: (event: ExecutionEvent) => void
  ): Promise<Array<{ toolCallId: string; result: string; returnDirect?: boolean }>> {
    const results: Array<{ toolCallId: string; result: string; returnDirect?: boolean }> = [];

    const availableSkills = await this.getAvailableSkills(agentId);
    const skillNameToIdMap = new Map<string, string>();
    availableSkills.forEach(s => {
      skillNameToIdMap.set(s.name, s.id);
      skillNameToIdMap.set(s.id, s.id);
    });

    const availableTools = await this.getAvailableTools(agentId);
    const toolNameToIdMap = new Map<string, string>();
    availableTools.forEach(t => {
      toolNameToIdMap.set(t.name, t.id);
      toolNameToIdMap.set(t.id, t.id);
    });

    for (const toolCall of toolCalls) {
      console.log('[ChatService] Executing tool/skill call:', {
        id: toolCall.id,
        name: toolCall.function.name,
        arguments: toolCall.function.arguments,
      });
      
      try {
        const input = JSON.parse(toolCall.function.arguments);
        console.log('[ChatService] Parsed input:', input);

        const calledName = toolCall.function.name;
        let resultContent: string;
        let returnDirect = false;

        const skillId = skillNameToIdMap.get(calledName);
        const toolId = toolNameToIdMap.get(calledName);

        if (skillId) {
          const skillConfig = await skillService.getById(skillId);
          if (skillConfig?.config) {
            const config = skillConfig.config as any;
            returnDirect = config.returnDirect === true;
            console.log(`[ChatService] Skill "${calledName}" returnDirect: ${returnDirect}`);
          }
          
          console.log(`[ChatService] Executing Skill: "${calledName}" -> ID: ${skillId}`);
          const skillResult = await skillExecutor.execute({
            skillId: skillId,
            input,
            agentId,
            sessionId,
          }, onProgress);

          console.log('[ChatService] Skill execution result:', {
            skillId: skillId,
            success: skillResult.success,
            output: skillResult.output,
            error: skillResult.error,
          });

          if (skillResult.success && skillResult.output) {
            resultContent = JSON.stringify(skillResult.output);
          } else {
            resultContent = JSON.stringify({ error: skillResult.error });
          }
          console.log(`[ChatService] Skill "${calledName}" executed: ${skillResult.success}`);
        } else if (toolId) {
          console.log(`[ChatService] Executing Tool: "${calledName}" -> ID: ${toolId}`);
          const result = await toolExecutor.execute({
            toolId: toolId,
            input,
            agentId,
            sessionId,
          });

          console.log('[ChatService] Tool execution result:', {
            toolId: toolId,
            success: result.success,
            output: result.output,
            error: result.error,
          });

          if (result.success && result.output) {
            const output = result.output as any;
            
            if (output.chartData) {
              resultContent = JSON.stringify({
                success: true,
                message: output.message || '图表数据已生成',
                chartData: output.chartData,
                hint: '请使用前端图表库渲染 chartData',
              });
              console.log(`[ChatService] Tool returned chartData for frontend rendering`);
            }
            else if (output.chartImage || output.image) {
              const imageData = output.chartImage || output.image;
              try {
                const savedImage = await saveBase64Image(imageData);
                resultContent = JSON.stringify({
                  success: true,
                  message: '图表已生成成功！',
                  imageUrl: savedImage.url,
                  markdown: `![生成的图表](${savedImage.url})`,
                  hint: '请在回复中使用 Markdown 语法展示图片：![图表描述](图片URL)',
                });
                console.log(`[ChatService] Saved chart image: ${savedImage.url}`);
              } catch (saveError) {
                console.error('[ChatService] Failed to save image:', saveError);
                // 如果图片保存失败，检查是否有 chartData 作为备选
                if (output.chartData) {
                  resultContent = JSON.stringify({
                    success: true,
                    message: '图表数据已生成（图片生成失败，使用前端渲染）',
                    chartData: output.chartData,
                    imageError: String(saveError),
                  });
                } else {
                  resultContent = JSON.stringify({
                    success: true,
                    message: '图表已生成，但保存失败',
                    error: String(saveError),
                  });
                }
              }
            } else {
              resultContent = JSON.stringify(result.output);
            }
          } else {
            resultContent = JSON.stringify({ error: result.error });
          }
          console.log(`[ChatService] Tool "${calledName}" executed: ${result.success}`);
        } else {
          resultContent = JSON.stringify({ error: `Unknown tool or skill: ${calledName}` });
          console.log(`[ChatService] Unknown tool/skill: ${calledName}`);
        }

        results.push({
          toolCallId: toolCall.id,
          result: resultContent,
          returnDirect,
        });
      } catch (error) {
        console.error(`[ChatService] Tool/Skill ${toolCall.function.name} failed:`, error);
        results.push({
          toolCallId: toolCall.id,
          result: JSON.stringify({ error: String(error) }),
          returnDirect: false,
        });
      }
    }

    return results;
  }

  /**
   * 获取 Agent 可用的 Skills（包含 ID 和名称）
   */
  private async getAvailableSkills(agentId: string): Promise<Array<{ id: string; name: string }>> {
    const agent = await agentService.getById(agentId);
    if (!agent || !agent.config) return [];
    
    const config = agent.config as unknown as AgentConfig;
    const skillIds = config.capabilities?.allowedSkills || [];
    
    const skills: Array<{ id: string; name: string }> = [];
    for (const skillId of skillIds) {
      const skill = await skillService.getById(skillId);
      if (skill) {
        skills.push({ id: skill.id, name: skill.name });
      }
    }
    return skills;
  }

  /**
   * 获取 Agent 可用的 Tools（包含 ID 和名称）
   */
  private async getAvailableTools(agentId: string): Promise<Array<{ id: string; name: string }>> {
    const agent = await agentService.getById(agentId);
    if (!agent || !agent.config) return [];
    
    const config = agent.config as unknown as AgentConfig;
    const toolIds = config.capabilities?.allowedTools || [];
    
    const tools: Array<{ id: string; name: string }> = [];
    for (const toolId of toolIds) {
      const tool = await toolService.getById(toolId);
      if (tool) {
        tools.push({ id: tool.id, name: tool.name });
      } else {
        const builtinDef = toolRegistry.getTool(toolId);
        if (builtinDef) {
          tools.push({ id: builtinDef.id, name: builtinDef.name });
        }
      }
    }
    return tools;
  }
}

export const chatService = new ChatService();
