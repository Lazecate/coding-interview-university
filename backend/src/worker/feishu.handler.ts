/**
 * 飞书消息任务处理器
 * 处理飞书消息类型的任务，支持流式回复、预览和云文档生成
 */

import { Job } from 'bullmq';
import { Prisma } from '@prisma/client';
import { BaseTaskHandler } from './base.handler.js';
import { TaskResult, NotifyBotTaskData } from '../queue/types.js';
import { TASK_PROCESSING_CONFIG } from '../queue/config.js';
import { chatService } from '../services/chat.service.js';
import { updateTaskStatus, addTask } from '../queue/task.queue.js';
import { FeishuBridge, feishuMessageBridge } from '../connectors/feishu/bridge.js';
import { parseWorkspace } from '../connectors/feishu/ws-client.js';
import { prisma } from '../config/database.js';
import type { FeishuBotConfig, FeishuMentionConfig } from '../connectors/feishu/types.js';

import type { FeishuMessageTaskData } from '../queue/types.js';

/**
 * 检测消息是否包含触发关键词
 * @param message 消息内容
 * @param config Mention 配置
 * @returns 匹配结果：是否匹配、匹配的关键词、清理后的消息
 */
function detectMentionKeyword(
  message: string,
  config?: FeishuMentionConfig
): { matched: boolean; keyword?: string; cleanedMessage: string } {
  if (!config?.enabled || !config.keywords?.length) {
    return { matched: false, cleanedMessage: message };
  }

  for (const keyword of config.keywords) {
    if (message.includes(keyword)) {
      const cleanedMessage = message.replace(keyword, '').trim();
      return { matched: true, keyword, cleanedMessage };
    }
  }

  return { matched: false, cleanedMessage: message };
}

/**
 * 构建 Mention 文本（用于飞书消息中 @ 用户）
 * @param userOpenIds 用户 Open ID 列表（人类用户，格式：ou_xxx）
 * @returns Mention 文本，如 "<at user_id=ou_xxx></at>"
 */
function buildMentionText(userOpenIds: string[]): string {
  if (!userOpenIds?.length) {
    return '';
  }
  return userOpenIds.map(openId => `<at id=${openId}></at>`).join(' ');
}

/**
 * 构建带 Mention 的卡片元素
 * @param text 原始文本
 * @param mentionText Mention 文本
 * @returns 卡片元素数组
 */
function buildCardElementsWithMention(text: string, mentionText: string): any[] {
  const elements = convertMarkdownToCardElements(text);
  
  if (mentionText) {
    elements.unshift({
      tag: 'div',
      text: {
        tag: 'lark_md',
        content: mentionText,
      },
    });
  }
  
  return elements;
}

/**
 * 构建飞书交互式卡片消息内容
 */
function buildInteractiveCard(text: string, title?: string, template: string = 'blue'): string {
  const elements = convertMarkdownToCardElements(text);

  const card: any = {
    config: {
      wide_screen_mode: true,
    },
    elements: elements,
  };

  if (title) {
    card.header = {
      template: template,
      title: {
        tag: 'plain_text',
        content: title,
      },
    };
  }

  return JSON.stringify(card);
}

/**
 * 将 Markdown 标题转换为飞书卡片标题组件
 */
function convertMarkdownToCardElements(text: string): any[] {
  const lines = text.split('\n');
  const elements: any[] = [];
  let currentMarkdown = '';

  for (const line of lines) {
    const headerMatch = line.match(/^(#{1,6})\s+(.+)$/);

    if (headerMatch) {
      if (currentMarkdown.trim()) {
        elements.push({
          tag: 'markdown',
          content: currentMarkdown.trim(),
        });
        currentMarkdown = '';
      }

      const titleText = headerMatch[2];
      elements.push({
        tag: 'div',
        text: {
          tag: 'lark_md',
          content: `**${titleText}**`,
        },
      });
    } else {
      currentMarkdown += line + '\n';
    }
  }

  if (currentMarkdown.trim()) {
    elements.push({
      tag: 'markdown',
      content: currentMarkdown.trim(),
    });
  }

  return elements;
}

/**
 * 构建文档预览卡片
 * 使用飞书链接预览组件显示文档卡片
 */
function buildDocumentPreviewCard(docTitle: string, docUrl: string): Record<string, unknown> {
  return {
    config: {
      wide_screen_mode: true,
    },
    header: {
      template: 'green',
      title: {
        tag: 'plain_text',
        content: '📄 文档已生成',
      },
    },
    elements: [
      {
        tag: 'div',
        text: {
          tag: 'lark_md',
          content: `**${docTitle}**`,
        },
      },
      {
        tag: 'div',
        text: {
          tag: 'lark_md',
          content: '完整回复已生成飞书文档，点击下方链接查看：',
        },
      },
      {
        tag: 'action',
        actions: [
          {
            tag: 'button',
            text: {
              tag: 'plain_text',
              content: '查看文档',
            },
            type: 'primary',
            url: docUrl,
          },
        ],
      },
    ],
  };
}

/**
 * 飞书消息任务处理器类
 */
export class FeishuMessageTaskHandler extends BaseTaskHandler<FeishuMessageTaskData> {
  taskType = 'feishu_message';

  async handle(job: Job<FeishuMessageTaskData>): Promise<TaskResult> {
    const startTime = Date.now();
    const data = job.data;

    console.log(`[FeishuMessageTaskHandler] Processing task ${job.id} for agent ${data.agentId}, chat ${data.chatId}`);

    try {
      await updateTaskStatus(job.id!, 'active', { startedAt: new Date() });

      const result = await this.withTimeout(
        this.processFeishuMessage(data),
        TASK_PROCESSING_CONFIG.taskTimeout
      );

      const duration = Date.now() - startTime;
      await updateTaskStatus(job.id!, 'completed', {
        result: result.output as Prisma.InputJsonValue,
        completedAt: new Date(),
        duration,
      });

      console.log(`[FeishuMessageTaskHandler] Task ${job.id} completed in ${duration}ms`);
      return this.createSuccessResult(result.output, duration);
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      console.error(`[FeishuMessageTaskHandler] Task ${job.id} failed:`, errorMessage);

      await updateTaskStatus(job.id!, 'failed', {
        error: errorMessage,
        completedAt: new Date(),
        duration,
      });

      return this.createErrorResult(errorMessage, duration);
    }
  }

  /**
   * 处理飞书消息
   * 复用原有 ws-client.ts 的逻辑：流式获取回复，支持预览和云文档生成
   */
  private async processFeishuMessage(data: FeishuMessageTaskData): Promise<TaskResult> {
    const {
      agentId,
      message,
      chatId,
      receiveId,
      receiveIdType,
      feishuConfig,
      sessionId: initialSessionId,
    } = data;

    // 检测 mention 关键词
    console.log(`[FeishuMessageTaskHandler] ========== 开始处理消息 ==========`);
    console.log(`[FeishuMessageTaskHandler] agentId: ${agentId}, chatId: ${chatId}`);
    console.log(`[FeishuMessageTaskHandler] feishuConfig.mention:`, JSON.stringify(feishuConfig.mention, null, 2));
    
    const mentionResult = detectMentionKeyword(message, feishuConfig.mention);
    const processedMessage = mentionResult.cleanedMessage;
    const hasUserMentions = feishuConfig.mention?.userOpenIds?.length;
    const hasNotifyBots = feishuConfig.mention?.notifyBotIds?.length;
    const shouldMentionUsers = mentionResult.matched && hasUserMentions;
    const shouldNotifyBots = mentionResult.matched && hasNotifyBots;
    const mentionText = shouldMentionUsers 
      ? buildMentionText(feishuConfig.mention!.userOpenIds || []) 
      : '';
    
    console.log(`[FeishuMessageTaskHandler] mentionResult:`, mentionResult);
    console.log(`[FeishuMessageTaskHandler] hasUserMentions: ${hasUserMentions}, hasNotifyBots: ${hasNotifyBots}`);
    console.log(`[FeishuMessageTaskHandler] shouldMentionUsers: ${shouldMentionUsers}, shouldNotifyBots: ${shouldNotifyBots}`);
    console.log(`[FeishuMessageTaskHandler] mentionText: "${mentionText}"`);
    
    if (mentionResult.matched) {
      const userCount = feishuConfig.mention?.userOpenIds?.length || 0;
      const botCount = feishuConfig.mention?.notifyBotIds?.length || 0;
      console.log(`[FeishuMessageTaskHandler] 关键词 "${mentionResult.keyword}" 触发，将 @ ${userCount} 个用户，通知 ${botCount} 个机器人`);
    }

    const DOC_THRESHOLD = 500;
    let fullResponse = '';
    let notifiedDocCreation = false;
    let sentPreviewText = false;
    let currentSessionId = initialSessionId;

    try {
      let chunkCount = 0;

      for await (const chunk of chatService.chatStream(agentId, {
        message: processedMessage,
        sessionId: currentSessionId,
      })) {
        chunkCount++;

        // 保存 sessionId（只保存首次创建的）
        if (chunk.sessionId && !currentSessionId) {
          currentSessionId = chunk.sessionId;
          console.log(`[FeishuMessageTaskHandler] Saved session ${currentSessionId} for chat ${chatId}`);
        }

        if (chunk.delta) {
          fullResponse += chunk.delta;

          // 超过 500 字符，先发预览
          if (!notifiedDocCreation && fullResponse.length > DOC_THRESHOLD) {
            notifiedDocCreation = true;

            const previewText = fullResponse.substring(0, DOC_THRESHOLD);
            await feishuMessageBridge.sendCard(
              agentId,
              feishuConfig,
              receiveId,
              receiveIdType,
              JSON.parse(buildInteractiveCard(previewText))
            );
            sentPreviewText = true;

            await feishuMessageBridge.sendCard(
              agentId,
              feishuConfig,
              receiveId,
              receiveIdType,
              JSON.parse(buildInteractiveCard('回复内容较长，正在生成飞书文档...', '生成文档中', 'orange'))
            );
          }
        }
      }

      console.log(`[FeishuMessageTaskHandler] Received ${chunkCount} chunks, total length: ${fullResponse.length}`);

      // 处理最终回复
      if (fullResponse.length > DOC_THRESHOLD) {
        // 从内容中提取标题（取第一行或前50个字符）
        const firstLine = fullResponse.split('\n')[0]?.trim();
        let docTitle = 'Agent 回复';
        if (firstLine && firstLine.length > 0) {
          docTitle = firstLine.length > 50 ? firstLine.substring(0, 50) + '...' : firstLine;
        }
        const title = `${docTitle} - ${new Date().toLocaleString('zh-CN')}`;
        const docResult = await feishuMessageBridge.createDocument(
          agentId,
          feishuConfig,
          title,
          fullResponse
        );

        if (docResult.success && docResult.documentToken) {
          // 构建文档链接 - 处理 domain 可能包含协议头的情况
          let domain = feishuConfig.domain || 'feishu.cn';
          // 移除协议头 (http:// 或 https://)
          domain = domain.replace(/^https?:\/\//, '');
          // 确保没有尾部斜杠
          domain = domain.replace(/\/$/, '');
          const docUrl = `https://${domain}/docx/${docResult.documentToken}`;

          // 构建带链接预览的卡片
          const docPreviewCard = buildDocumentPreviewCard(docTitle, docUrl);
          
          // 如果需要 mention 用户，在卡片头部添加
          let finalCard = docPreviewCard;
          if (shouldMentionUsers && mentionText) {
            console.log(`[FeishuMessageTaskHandler] Adding user mention to document preview card: "${mentionText}"`);
            const originalElements = docPreviewCard.elements as any[];
            // 将 mention 和第一个文本元素合并
            const firstElement = originalElements[0];
            const mergedContent = `${mentionText}\n\n${firstElement?.text?.content || ''}`;
            
            finalCard = {
              config: { wide_screen_mode: true },
              header: docPreviewCard.header,
              elements: [
                {
                  tag: 'div',
                  text: {
                    tag: 'lark_md',
                    content: mergedContent,
                  },
                },
                ...originalElements.slice(1),
              ],
            };
          }
          
          console.log(`[FeishuMessageTaskHandler] Final card to send:`, JSON.stringify(finalCard, null, 2));
          
          await feishuMessageBridge.sendCard(
            agentId,
            feishuConfig,
            receiveId,
            receiveIdType,
            finalCard
          );
        } else {
          // 文档创建失败，发送完整文本
          console.error(`[FeishuMessageTaskHandler] Failed to create document: ${docResult.error}`);
          await this.sendFullResponse(agentId, feishuConfig, receiveId, receiveIdType, fullResponse, shouldMentionUsers ? mentionText : undefined);
        }
      } else {
        // 短回复直接发送
        if (!sentPreviewText) {
          // 构建带 mention 的卡片
          console.log(`[FeishuMessageTaskHandler] Sending short response, shouldMentionUsers: ${shouldMentionUsers}, mentionText: "${mentionText}"`);
          const cardWithMention = shouldMentionUsers
            ? {
                config: { wide_screen_mode: true },
                elements: buildCardElementsWithMention(fullResponse, mentionText),
              }
            : JSON.parse(buildInteractiveCard(fullResponse));
          
          console.log(`[FeishuMessageTaskHandler] Card elements:`, JSON.stringify(cardWithMention).slice(0, 500));
          
          await feishuMessageBridge.sendCard(
            agentId,
            feishuConfig,
            receiveId,
            receiveIdType,
            cardWithMention
          );
        }
      }

      // 通知机器人（如果需要）
      if (shouldNotifyBots && feishuConfig.mention?.notifyBotIds?.length) {
        console.log(`[FeishuMessageTaskHandler] ========== 开始通知机器人 ==========`);
        await this.notifyBots({
          sourceAgentId: agentId,
          notifyBotIds: feishuConfig.mention.notifyBotIds,
          fullResponse,
          chatId,
          receiveId,
          receiveIdType,
          feishuConfig,
          sessionId: currentSessionId,
        });
      }

      return {
        success: true,
        output: {
          sessionId: currentSessionId,
          chatId,
          messageLength: fullResponse.length,
          documentCreated: fullResponse.length > DOC_THRESHOLD,
          notifiedBots: shouldNotifyBots ? feishuConfig.mention?.notifyBotIds?.length : 0,
        },
      };
    } catch (error) {
      console.error(`[FeishuMessageTaskHandler] Error processing message:`, error);

      // 发送错误提示
      try {
        await feishuMessageBridge.sendCard(
          agentId,
          feishuConfig,
          receiveId,
          receiveIdType,
          JSON.parse(buildInteractiveCard('抱歉，处理消息时出现错误，请稍后重试。', '❌ 处理失败', 'red'))
        );
      } catch (sendError) {
        console.error(`[FeishuMessageTaskHandler] Failed to send error message:`, sendError);
      }

      throw error;
    }
  }

  /**
   * 发送完整回复（分段发送）
   */
  private async sendFullResponse(
    agentId: string,
    feishuConfig: FeishuBotConfig,
    receiveId: string,
    receiveIdType: 'open_id' | 'chat_id',
    fullResponse: string,
    mentionText?: string
  ): Promise<void> {
    const MAX_MESSAGE_LENGTH = 5000;

    if (fullResponse.length <= MAX_MESSAGE_LENGTH) {
      const cardWithMention = mentionText
        ? {
            config: { wide_screen_mode: true },
            elements: buildCardElementsWithMention(fullResponse, mentionText),
          }
        : JSON.parse(buildInteractiveCard(fullResponse));
      
      await feishuMessageBridge.sendCard(
        agentId,
        feishuConfig,
        receiveId,
        receiveIdType,
        cardWithMention
      );
    } else {
      // 分段发送
      const chunks: string[] = [];
      for (let i = 0; i < fullResponse.length; i += MAX_MESSAGE_LENGTH) {
        chunks.push(fullResponse.slice(i, i + MAX_MESSAGE_LENGTH));
      }

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const header = i === 0 ? '' : `（续 ${i + 1}/${chunks.length}）\n\n`;
        const content = header + chunk;
        
        // 只在第一条消息添加 mention
        const cardContent = (i === 0 && mentionText)
          ? {
              config: { wide_screen_mode: true },
              elements: buildCardElementsWithMention(content, mentionText),
            }
          : JSON.parse(buildInteractiveCard(content));
        
        await feishuMessageBridge.sendCard(
          agentId,
          feishuConfig,
          receiveId,
          receiveIdType,
          cardContent
        );
      }
    }
  }

  /**
   * 通知机器人
   * 当 Agent A 完成任务后，创建任务通知 Agent B（机器人）继续处理
   * @param params 通知参数
   */
  private async notifyBots(params: {
    sourceAgentId: string;
    notifyBotIds: string[];
    fullResponse: string;
    chatId: string;
    receiveId: string;
    receiveIdType: 'open_id' | 'chat_id';
    feishuConfig: FeishuBotConfig;
    sessionId?: string;
  }): Promise<void> {
    const { sourceAgentId, notifyBotIds, fullResponse, chatId, receiveId, receiveIdType, feishuConfig, sessionId } = params;

    console.log(`[FeishuMessageTaskHandler] ========== notifyBots 开始 ==========`);
    console.log(`[FeishuMessageTaskHandler] 参数详情:`);
    console.log(`  - sourceAgentId: ${sourceAgentId}`);
    console.log(`  - notifyBotIds: ${JSON.stringify(notifyBotIds)}`);
    console.log(`  - chatId: ${chatId}`);
    console.log(`  - receiveId: ${receiveId}`);
    console.log(`  - receiveIdType: ${receiveIdType}`);
    console.log(`  - fullResponse 长度: ${fullResponse.length}`);
    console.log(`  - fullResponse 内容(前500字符): ${fullResponse.substring(0, 500)}...`);
    console.log(`  - sessionId: ${sessionId}`);

    for (let i = 0; i < notifyBotIds.length; i++) {
      const botId = notifyBotIds[i];
      console.log(`[FeishuMessageTaskHandler] ---------- 处理第 ${i + 1}/${notifyBotIds.length} 个机器人 ----------`);
      console.log(`[FeishuMessageTaskHandler] 机器人 App ID: ${botId}`);
      
      try {
        console.log(`[FeishuMessageTaskHandler] 正在查找机器人 ${botId} 对应的 Agent...`);
        
        // 根据 feishuAppId 查找对应的 Agent
        const targetAgent = await prisma.agent.findFirst({
          where: {
            feishuAppId: botId,
            feishuBotEnabled: true,
          },
        });

        if (!targetAgent) {
          console.warn(`[FeishuMessageTaskHandler] ❌ 未找到机器人 ${botId} 对应的 Agent，跳过`);
          console.warn(`[FeishuMessageTaskHandler] 请检查:`);
          console.warn(`  1. 是否存在 feishuAppId=${botId} 的 Agent`);
          console.warn(`  2. 该 Agent 的 feishuBotEnabled 是否为 true`);
          continue;
        }

        console.log(`[FeishuMessageTaskHandler] ✅ 找到目标 Agent:`);
        console.log(`  - Agent ID: ${targetAgent.id}`);
        console.log(`  - Agent 名称: ${targetAgent.name}`);
        console.log(`  - Agent 类型: ${targetAgent.type}`);
        console.log(`  - Agent 状态: ${targetAgent.status}`);

        // 检查目标 Agent 是否有飞书配置
        if (!targetAgent.feishuAppId || !targetAgent.feishuAppSecret) {
          console.warn(`[FeishuMessageTaskHandler] ❌ 目标 Agent ${targetAgent.id} 没有飞书配置，跳过`);
          console.warn(`  - feishuAppId: ${targetAgent.feishuAppId || '未配置'}`);
          console.warn(`  - feishuAppSecret: ${targetAgent.feishuAppSecret ? '已配置' : '未配置'}`);
          continue;
        }

        // 解析目标 Agent 的 workspace 配置
        const workspace = targetAgent.feishuWorkspace || 'https://feishu.cn';
        const { domain, folderToken } = parseWorkspace(workspace);
        
        console.log(`[FeishuMessageTaskHandler] 目标 Agent workspace 配置:`);
        console.log(`  - workspace: ${workspace}`);
        console.log(`  - domain: ${domain}`);
        console.log(`  - folderToken: ${folderToken || '未配置'}`);

        // 创建通知机器人任务
        // 注意：使用目标 Agent 的飞书配置，因为消息是以目标 Agent 的身份发送
        const taskData: NotifyBotTaskData = {
          taskType: 'notify_bot',
          targetAgentId: targetAgent.id,
          sourceAgentId,
          message: fullResponse,
          chatId,
          receiveId,
          receiveIdType,
          feishuConfig: {
            appId: targetAgent.feishuAppId,
            appSecret: targetAgent.feishuAppSecret,
            domain,
            folderToken,
          },
          targetAgentMention: (targetAgent as any).feishuMention || undefined,
          sessionId,
        };

        console.log(`[FeishuMessageTaskHandler] 创建 notify_bot 任务:`);
        console.log(`  - taskType: ${taskData.taskType}`);
        console.log(`  - targetAgentId: ${taskData.targetAgentId}`);
        console.log(`  - sourceAgentId: ${taskData.sourceAgentId}`);
        console.log(`  - chatId: ${taskData.chatId}`);
        console.log(`  - message 长度: ${taskData.message.length}`);
        console.log(`  - message 内容(前300字符): ${taskData.message.substring(0, 300)}...`);

        const result = await addTask(taskData, { priority: 5 });
        console.log(`[FeishuMessageTaskHandler] ✅ notify_bot 任务已提交:`);
        console.log(`  - jobId: ${result.jobId}`);
        console.log(`  - dbTaskId: ${result.dbTaskId}`);
      } catch (error) {
        console.error(`[FeishuMessageTaskHandler] ❌ 通知机器人 ${botId} 失败:`);
        if (error instanceof Error) {
          console.error(`  - 错误类型: ${error.constructor.name}`);
          console.error(`  - 错误消息: ${error.message}`);
          console.error(`  - 错误堆栈: ${error.stack}`);
        } else {
          console.error(`  - 错误内容: ${JSON.stringify(error)}`);
        }
      }
    }
    
    console.log(`[FeishuMessageTaskHandler] ========== notifyBots 结束 ==========`);
  }
}

export const feishuMessageTaskHandler = new FeishuMessageTaskHandler();

/**
 * 通知机器人任务处理器
 * 处理 notify_bot 类型的任务，当 Agent A 完成后通知 Agent B 继续处理
 */
export class NotifyBotTaskHandler extends BaseTaskHandler<NotifyBotTaskData> {
  taskType = 'notify_bot';

  async handle(job: Job<NotifyBotTaskData>): Promise<TaskResult> {
    const startTime = Date.now();
    const data = job.data;

    console.log(`[NotifyBotTaskHandler] ========== 开始处理通知任务 ==========`);
    console.log(`[NotifyBotTaskHandler] 任务详情:`);
    console.log(`  - jobId: ${job.id}`);
    console.log(`  - targetAgentId: ${data.targetAgentId}`);
    console.log(`  - sourceAgentId: ${data.sourceAgentId}`);
    console.log(`  - chatId: ${data.chatId}`);
    console.log(`  - receiveId: ${data.receiveId}`);
    console.log(`  - receiveIdType: ${data.receiveIdType}`);
    console.log(`  - message 长度: ${data.message.length}`);
    console.log(`  - message 内容(前300字符): ${data.message.substring(0, 300)}...`);
    console.log(`  - sessionId: ${data.sessionId}`);
    console.log(`  - feishuConfig.domain: ${data.feishuConfig.domain}`);

    try {
      await updateTaskStatus(job.id!, 'active', { startedAt: new Date() });

      const result = await this.withTimeout(
        this.processNotifyBot(data),
        TASK_PROCESSING_CONFIG.taskTimeout
      );

      const duration = Date.now() - startTime;
      await updateTaskStatus(job.id!, 'completed', {
        result: result.output as Prisma.InputJsonValue,
        completedAt: new Date(),
        duration,
      });

      console.log(`[NotifyBotTaskHandler] ✅ 任务完成，耗时 ${duration}ms`);
      console.log(`[NotifyBotTaskHandler] ========== 通知任务结束 ==========`);
      return this.createSuccessResult(result.output, duration);
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      console.error(`[NotifyBotTaskHandler] ❌ 任务失败:`);
      if (error instanceof Error) {
        console.error(`  - 错误类型: ${error.constructor.name}`);
        console.error(`  - 错误消息: ${error.message}`);
        console.error(`  - 错误堆栈: ${error.stack}`);
      } else {
        console.error(`  - 错误内容: ${JSON.stringify(error)}`);
      }

      await updateTaskStatus(job.id!, 'failed', {
        error: errorMessage,
        completedAt: new Date(),
        duration,
      });

      return this.createErrorResult(errorMessage, duration);
    }
  }

  /**
   * 处理通知机器人任务
   * 将源 Agent 的响应作为输入，调用目标 Agent 进行处理
   */
  private async processNotifyBot(data: NotifyBotTaskData): Promise<TaskResult> {
    const { targetAgentId, sourceAgentId, message, chatId, receiveId, receiveIdType, feishuConfig, sessionId, targetAgentMention } = data;

    console.log(`[NotifyBotTaskHandler] 开始调用目标 Agent...`);
    console.log(`  - 目标 Agent ID: ${targetAgentId}`);
    console.log(`  - 源 Agent ID: ${sourceAgentId}`);
    console.log(`  - 输入消息长度: ${message.length}`);
    console.log(`[NotifyBotTaskHandler] targetAgentMention:`, JSON.stringify(targetAgentMention, null, 2));

    // 检测 mention 关键词（复用 FeishuMessageTaskHandler 的逻辑）
    const mentionResult = detectMentionKeyword(message, targetAgentMention);
    const processedMessage = mentionResult.cleanedMessage;
    const hasUserMentions = targetAgentMention?.userOpenIds?.length;
    const shouldMentionUsers = mentionResult.matched && hasUserMentions;
    const mentionText = shouldMentionUsers 
      ? buildMentionText(targetAgentMention!.userOpenIds || []) 
      : '';

    console.log(`[NotifyBotTaskHandler] mentionResult:`, mentionResult);
    console.log(`[NotifyBotTaskHandler] shouldMentionUsers: ${shouldMentionUsers}, mentionText: "${mentionText}"`);

    // 构造提示消息，使用清理后的消息
    const notifyPrompt = `[系统通知] 你被 Agent ${sourceAgentId} 通知来处理以下任务：\n\n${processedMessage}`;
    console.log(`[NotifyBotTaskHandler] 构造的提示消息(前200字符): ${notifyPrompt.substring(0, 200)}...`);

    let fullResponse = '';

    try {
      let chunkCount = 0;

      console.log(`[NotifyBotTaskHandler] 开始调用 ChatService.chatStream...`);
      console.log(`[NotifyBotTaskHandler] 注意：不传递 sessionId，让目标 Agent 创建新会话`);
      
      // 不传递 sessionId，让目标 Agent 创建自己的新会话
      // 因为 sessionId 是源 Agent 的会话，不能用于目标 Agent
      for await (const chunk of chatService.chatStream(targetAgentId, {
        message: notifyPrompt,
        sessionId: undefined, // 不传递源 Agent 的 sessionId
      })) {
        chunkCount++;

        if (chunk.delta) {
          fullResponse += chunk.delta;
        }
        
        // 每 50 个 chunk 打印一次进度
        if (chunkCount % 50 === 0) {
          console.log(`[NotifyBotTaskHandler] 已处理 ${chunkCount} 个 chunks，当前响应长度: ${fullResponse.length}`);
        }
      }

      console.log(`[NotifyBotTaskHandler] ChatService 调用完成:`);
      console.log(`  - 总 chunk 数: ${chunkCount}`);
      console.log(`  - 响应总长度: ${fullResponse.length}`);
      console.log(`  - 响应内容(前300字符): ${fullResponse.substring(0, 300)}...`);

      // 发送响应到飞书群聊
      const DOC_THRESHOLD = 500;

      if (fullResponse.length > DOC_THRESHOLD) {
        console.log(`[NotifyBotTaskHandler] 响应超过 ${DOC_THRESHOLD} 字符，将生成文档...`);
        const firstLine = fullResponse.split('\n')[0]?.trim();
        let docTitle = 'Agent 回复';
        if (firstLine && firstLine.length > 0) {
          docTitle = firstLine.length > 50 ? firstLine.substring(0, 50) + '...' : firstLine;
        }
        const title = `${docTitle} - ${new Date().toLocaleString('zh-CN')}`;
        
        console.log(`[NotifyBotTaskHandler] 开始创建飞书文档:`);
        console.log(`  - 文档标题: ${title}`);
        console.log(`  - 文档内容长度: ${fullResponse.length}`);
        
        const docResult = await feishuMessageBridge.createDocument(
          targetAgentId,
          feishuConfig,
          title,
          fullResponse
        );

        console.log(`[NotifyBotTaskHandler] 文档创建结果:`);
        console.log(`  - success: ${docResult.success}`);
        console.log(`  - documentToken: ${docResult.documentToken}`);
        console.log(`  - error: ${docResult.error}`);

        if (docResult.success && docResult.documentToken) {
          let domain = feishuConfig.domain || 'feishu.cn';
          domain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
          const docUrl = `https://${domain}/docx/${docResult.documentToken}`;

          console.log(`[NotifyBotTaskHandler] 构建文档链接:`);
          console.log(`  - domain: ${domain}`);
          console.log(`  - docUrl: ${docUrl}`);

          const card = buildDocumentPreviewCard(docTitle, docUrl);
          
          // 如果需要 mention 用户，在卡片头部添加
          let finalCard = card;
          if (shouldMentionUsers && mentionText) {
            console.log(`[NotifyBotTaskHandler] Adding user mention to document preview card: "${mentionText}"`);
            const originalElements = card.elements as any[];
            const firstElement = originalElements[0];
            const mergedContent = `${mentionText}\n\n${firstElement?.text?.content || ''}`;
            
            finalCard = {
              config: { wide_screen_mode: true },
              header: card.header,
              elements: [
                {
                  tag: 'div',
                  text: {
                    tag: 'lark_md',
                    content: mergedContent,
                  },
                },
                ...originalElements.slice(1),
              ],
            };
          }
          
          console.log(`[NotifyBotTaskHandler] 开始发送文档卡片到群聊 ${chatId}...`);
          
          await feishuMessageBridge.sendCard(
            targetAgentId,
            feishuConfig,
            receiveId,
            receiveIdType,
            finalCard
          );
          
          console.log(`[NotifyBotTaskHandler] ✅ 文档卡片已发送`);
        } else {
          console.warn(`[NotifyBotTaskHandler] ⚠️ 文档创建失败，改为分段发送`);
          // 文档创建失败，分段发送
          await this.sendFullResponse(targetAgentId, feishuConfig, receiveId, receiveIdType, fullResponse, shouldMentionUsers ? mentionText : undefined);
        }
      } else {
        console.log(`[NotifyBotTaskHandler] 响应较短，直接发送卡片...`);
        // 短回复直接发送，支持 mention 用户
        const cardWithMention = shouldMentionUsers
          ? {
              config: { wide_screen_mode: true },
              elements: buildCardElementsWithMention(fullResponse, mentionText),
            }
          : JSON.parse(buildInteractiveCard(fullResponse));
        
        console.log(`[NotifyBotTaskHandler] Card elements:`, JSON.stringify(cardWithMention).slice(0, 500));
        
        await feishuMessageBridge.sendCard(
          targetAgentId,
          feishuConfig,
          receiveId,
          receiveIdType,
          cardWithMention
        );
        console.log(`[NotifyBotTaskHandler] ✅ 卡片已发送`);
      }

      console.log(`[NotifyBotTaskHandler] ✅ 响应已发送到群聊 ${chatId}`);

      return {
        success: true,
        output: {
          targetAgentId,
          sourceAgentId,
          chatId,
          messageLength: fullResponse.length,
        },
      };
    } catch (error) {
      console.error(`[NotifyBotTaskHandler] ❌ 处理失败:`);
      if (error instanceof Error) {
        console.error(`  - 错误类型: ${error.constructor.name}`);
        console.error(`  - 错误消息: ${error.message}`);
        console.error(`  - 错误堆栈: ${error.stack}`);
      } else {
        console.error(`  - 错误内容: ${JSON.stringify(error)}`);
      }

      // 发送错误提示
      try {
        console.log(`[NotifyBotTaskHandler] 尝试发送错误提示到群聊...`);
        await feishuMessageBridge.sendCard(
          targetAgentId,
          feishuConfig,
          receiveId,
          receiveIdType,
          JSON.parse(buildInteractiveCard('抱歉，处理通知任务时出现错误。', '❌ 处理失败', 'red'))
        );
        console.log(`[NotifyBotTaskHandler] 错误提示已发送`);
      } catch (sendError) {
        console.error(`[NotifyBotTaskHandler] ❌ 发送错误消息失败:`);
        if (sendError instanceof Error) {
          console.error(`  - 错误类型: ${sendError.constructor.name}`);
          console.error(`  - 错误消息: ${sendError.message}`);
        } else {
          console.error(`  - 错误内容: ${JSON.stringify(sendError)}`);
        }
      }

      throw error;
    }
  }

  /**
   * 发送完整回复（分段发送）
   */
  private async sendFullResponse(
    agentId: string,
    feishuConfig: FeishuBotConfig,
    receiveId: string,
    receiveIdType: 'open_id' | 'chat_id',
    fullResponse: string,
    mentionText?: string
  ): Promise<void> {
    const MAX_MESSAGE_LENGTH = 5000;

    if (fullResponse.length <= MAX_MESSAGE_LENGTH) {
      const cardWithMention = mentionText
        ? {
            config: { wide_screen_mode: true },
            elements: buildCardElementsWithMention(fullResponse, mentionText),
          }
        : JSON.parse(buildInteractiveCard(fullResponse));
      
      await feishuMessageBridge.sendCard(
        agentId,
        feishuConfig,
        receiveId,
        receiveIdType,
        cardWithMention
      );
    } else {
      const chunks: string[] = [];
      for (let i = 0; i < fullResponse.length; i += MAX_MESSAGE_LENGTH) {
        chunks.push(fullResponse.slice(i, i + MAX_MESSAGE_LENGTH));
      }

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const header = i === 0 ? '' : `（续 ${i + 1}/${chunks.length}）\n\n`;
        const content = header + chunk;
        
        // 只在第一条消息添加 mention
        const cardContent = (i === 0 && mentionText)
          ? {
              config: { wide_screen_mode: true },
              elements: buildCardElementsWithMention(content, mentionText),
            }
          : JSON.parse(buildInteractiveCard(content));
        
        await feishuMessageBridge.sendCard(
          agentId,
          feishuConfig,
          receiveId,
          receiveIdType,
          cardContent
        );
      }
    }
  }
}

export const notifyBotTaskHandler = new NotifyBotTaskHandler();
