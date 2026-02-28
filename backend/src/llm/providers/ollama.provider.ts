import ollama, { Ollama } from 'ollama';
import type { ChatParams, ChatResponse, StreamChunk, ProviderConfig } from '../types.js';
import { BaseProvider } from '../base.provider.js';

/**
 * Ollama Provider 实现
 */
export class OllamaProvider extends BaseProvider {
  name = 'ollama' as const;

  private client: Ollama;

  constructor(config: ProviderConfig) {
    super(config);
    if (config.baseUrl) {
      this.client = new Ollama({ host: config.baseUrl });
    } else {
      this.client = ollama;
    }
  }

  /**
   * 获取模型的 numCtx 参数
   */
  private getNumCtx(modelId: string): number | undefined {
    const model = this.config.chatModels.find((m) => m.id === modelId);
    return model?.numCtx;
  }

  /**
   * 聊天接口
   */
  async chat(params: ChatParams): Promise<ChatResponse> {
    const model = this.validateChatModel(params.model);
    const numCtx = this.getNumCtx(params.model);
    const optionsNumCtx = params.options?.num_ctx as number | undefined;
    const timeout = params.options?.timeout as number | undefined;

    console.log('[OllamaProvider] chat params:', {
      model: params.model,
      hasTools: !!params.tools,
      toolsCount: params.tools?.length,
    });

    try {
      const response = await this.client.chat({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
        })),
        tools: params.tools?.map(t => {
          // 清理工具定义中的特殊字符
          const cleanString = (str: string) => {
            if (!str) return str;
            return str
              .replace(/\n/g, ' ')
              .replace(/\t/g, ' ')
              .replace(/[ \t]+/g, ' ')
              .trim();
          };
          
          // 清理 JSON Schema 中的字符串值
          const cleanObject = (obj: any): any => {
            if (typeof obj === 'string') {
              return cleanString(obj);
            } else if (Array.isArray(obj)) {
              return obj.map(cleanObject);
            } else if (typeof obj === 'object' && obj !== null) {
              const cleaned: any = {};
              for (const key in obj) {
                cleaned[key] = cleanObject(obj[key]);
              }
              return cleaned;
            }
            return obj;
          };
          
          return {
            type: 'function',
            function: {
              name: cleanString(t.function.name),
              description: cleanString(t.function.description),
              parameters: cleanObject(t.function.parameters),
            },
          };
        }),
        options: {
          temperature: params.temperature,
          num_ctx: numCtx || optionsNumCtx,
          top_p: params.topP,
        },
        stream: false,
      });

      const toolCalls = response.message.tool_calls?.map((tc: any, idx: number) => {
        let argumentsStr = typeof tc.function?.arguments === 'string' 
          ? tc.function.arguments 
          : JSON.stringify(tc.function?.arguments || {});
        
        // 清理工具调用参数中的换行符和其他可能导致 JSON 解析错误的字符
        argumentsStr = argumentsStr.replace(/\n/g, ' ').replace(/\t/g, ' ').replace(/[ \t]+/g, ' ').trim();
        
        return {
          id: tc.id || `call_${idx}`,
          type: 'function' as const,
          function: {
            name: tc.function?.name || '',
            arguments: argumentsStr,
          },
        };
      });

      if (toolCalls && toolCalls.length > 0) {
        console.log('[OllamaProvider] Tool calls:', toolCalls.map(t => t.function.name));
      }

      return {
        id: `ollama-${Date.now()}`,
        model: response.model,
        content: response.message.content,
        toolCalls,
        usage: {
          promptTokens: response.prompt_eval_count || 0,
          completionTokens: response.eval_count || 0,
          totalTokens: (response.prompt_eval_count || 0) + (response.eval_count || 0),
        },
      };
    } catch (error) {
      this.handleError(error, params.model);
    }
  }

  /**
   * 流式聊天接口
   */
  async *chatStream(params: ChatParams): AsyncIterable<StreamChunk> {
    const model = this.validateChatModel(params.model);
    const numCtx = this.getNumCtx(params.model);
    const optionsNumCtx = params.options?.num_ctx as number | undefined;
    const timeout = params.options?.timeout as number | undefined;

    console.log('[OllamaProvider] chatStream params:', {
      model: params.model,
      messagesCount: params.messages.length,
      hasTools: !!params.tools,
      toolsCount: params.tools?.length,
    });

    try {
      // 清理所有消息和工具定义
      const cleanedMessages = params.messages.map((m) => {
        // 清理消息内容
        const cleanedContent = m.content.replace(/\n/g, ' ').replace(/\t/g, ' ').replace(/[ \t]+/g, ' ').trim();
        
        return {
          role: m.role as 'system' | 'user' | 'assistant',
          content: cleanedContent,
          tool_calls: m.toolCalls?.map(tc => {
            // 清理工具调用参数
            let argumentsStr = tc.function.arguments;
            argumentsStr = argumentsStr.replace(/\n/g, ' ').replace(/\t/g, ' ').replace(/[ \t]+/g, ' ').trim();
            
            return {
              function: {
                name: tc.function.name,
                arguments: JSON.parse(argumentsStr),
              },
            };
          }),
        };
      });

      const cleanedTools = params.tools?.map(t => {
        // 清理工具定义中的特殊字符
        const cleanString = (str: string) => {
          if (!str) return str;
          return str
            .replace(/\n/g, ' ')
            .replace(/\t/g, ' ')
            .replace(/[ \t]+/g, ' ')
            .trim();
        };
        
        // 清理 JSON Schema 中的字符串值
        const cleanObject = (obj: any): any => {
          if (typeof obj === 'string') {
            return cleanString(obj);
          } else if (Array.isArray(obj)) {
            return obj.map(cleanObject);
          } else if (typeof obj === 'object' && obj !== null) {
            const cleaned: any = {};
            for (const key in obj) {
              cleaned[key] = cleanObject(obj[key]);
            }
            return cleaned;
          }
          return obj;
        };
        
        return {
          type: 'function',
          function: {
            name: cleanString(t.function.name),
            description: cleanString(t.function.description),
            parameters: cleanObject(t.function.parameters),
          },
        };
      });

      console.log('[OllamaProvider] Sending request with cleaned data');
      
      // 调试：输出数据大小
      const messagesSize = JSON.stringify(cleanedMessages).length;
      const toolsSize = cleanedTools ? JSON.stringify(cleanedTools).length : 0;
      console.log('[OllamaProvider] Data size:', {
        messagesSize: `${(messagesSize / 1024).toFixed(2)} KB`,
        toolsSize: `${(toolsSize / 1024).toFixed(2)} KB`,
        totalSize: `${((messagesSize + toolsSize) / 1024).toFixed(2)} KB`,
      });
      
      // 调试：输出清理后的工具定义（仅前 500 字符）
      if (cleanedTools && cleanedTools.length > 0) {
        console.log('[OllamaProvider] Cleaned tools sample:', JSON.stringify(cleanedTools[0]).slice(0, 500));
      }
      
      const stream = await this.client.chat({
        model: params.model,
        messages: cleanedMessages,
        tools: cleanedTools,
        options: {
          temperature: params.temperature,
          num_ctx: numCtx || optionsNumCtx,
          top_p: params.topP,
        },
        stream: true,
      });

      const id = `ollama-${Date.now()}`;
      let accumulatedToolCalls: Map<number, { id: string; name: string; arguments: string }> = new Map();
      
      for await (const chunk of stream) {
        const content = chunk.message.content || '';
        const finishReason = chunk.done ? 'stop' : undefined;
        
        // 处理工具调用
        if (chunk.message.tool_calls) {
          for (let idx = 0; idx < chunk.message.tool_calls.length; idx++) {
            const tc = chunk.message.tool_calls[idx];
            const existing = accumulatedToolCalls.get(idx) || { id: '', name: '', arguments: '' };
            
            if (tc.function?.name) existing.name = tc.function.name;
            if (tc.function?.arguments) {
              existing.arguments = typeof tc.function.arguments === 'string' 
                ? tc.function.arguments 
                : JSON.stringify(tc.function.arguments);
            }
            
            accumulatedToolCalls.set(idx, existing);
          }
        }
        
        // 检查是否有工具调用完成
        const hasToolCalls = accumulatedToolCalls.size > 0;
        const isFinal = chunk.done || false;
        
        let toolCallDeltas: StreamChunk['toolCallDeltas'];
        if (isFinal && hasToolCalls) {
          toolCallDeltas = Array.from(accumulatedToolCalls.values()).map((tc, idx) => ({
            id: tc.id || `call_${idx}`,
            type: 'function' as const,
            function: {
              name: tc.name,
              arguments: tc.arguments,
            },
          }));
          console.log('[OllamaProvider] Tool calls completed:', toolCallDeltas);
        }

        if (content || toolCallDeltas || isFinal) {
          yield {
            id,
            delta: content,
            toolCallDeltas,
            isFinal,
          };
        }
      }
      
      console.log('[OllamaProvider] Stream completed');
    } catch (error) {
      console.error('[OllamaProvider] Stream error:', error);
      this.handleError(error, params.model);
    }
  }

  /**
   * Embedding 接口
   */
  async embed(text: string, model?: string): Promise<number[]> {
    const embeddingModel = model || this.getDefaultEmbeddingModel();
    if (!embeddingModel) {
      throw new Error('No embedding model configured for Ollama');
    }

    try {
      const response = await this.client.embed({
        model: embeddingModel,
        input: text,
      });

      return response.embeddings[0];
    } catch (error) {
      this.handleError(error, embeddingModel);
    }
  }
}
