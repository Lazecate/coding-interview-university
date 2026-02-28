/**
 * 飞书消息任务处理器
 * 处理飞书消息类型的任务，支持流式回复、预览和云文档生成
 */

import { Job } from 'bullmq';
import { Prisma } from '@prisma/client';
import { BaseTaskHandler } from './base.handler.js';
import { TaskResult } from '../queue/types.js';
import { TASK_PROCESSING_CONFIG } from '../queue/config.js';
import { chatService } from '../services/chat.service.js';
import { updateTaskStatus } from '../queue/task.queue.js';
import { FeishuBridge, feishuMessageBridge } from '../connectors/feishu/bridge.js';
import type { FeishuBotConfig } from '../connectors/feishu/types.js';

import type { FeishuMessageTaskData } from '../queue/types.js';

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

    const DOC_THRESHOLD = 500;
    let fullResponse = '';
    let notifiedDocCreation = false;
    let sentPreviewText = false;
    let currentSessionId = initialSessionId;

    try {
      let chunkCount = 0;

      for await (const chunk of chatService.chatStream(agentId, {
        message: message,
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
          await feishuMessageBridge.sendCard(
            agentId,
            feishuConfig,
            receiveId,
            receiveIdType,
            docPreviewCard
          );
        } else {
          // 文档创建失败，发送完整文本
          console.error(`[FeishuMessageTaskHandler] Failed to create document: ${docResult.error}`);
          await this.sendFullResponse(agentId, feishuConfig, receiveId, receiveIdType, fullResponse);
        }
      } else {
        // 短回复直接发送
        if (!sentPreviewText) {
          await feishuMessageBridge.sendCard(
            agentId,
            feishuConfig,
            receiveId,
            receiveIdType,
            JSON.parse(buildInteractiveCard(fullResponse))
          );
        }
      }

      return {
        success: true,
        output: {
          sessionId: currentSessionId,
          chatId,
          messageLength: fullResponse.length,
          documentCreated: fullResponse.length > DOC_THRESHOLD,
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
    fullResponse: string
  ): Promise<void> {
    const MAX_MESSAGE_LENGTH = 5000;

    if (fullResponse.length <= MAX_MESSAGE_LENGTH) {
      await feishuMessageBridge.sendCard(
        agentId,
        feishuConfig,
        receiveId,
        receiveIdType,
        JSON.parse(buildInteractiveCard(fullResponse))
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
        await feishuMessageBridge.sendCard(
          agentId,
          feishuConfig,
          receiveId,
          receiveIdType,
          JSON.parse(buildInteractiveCard(header + chunk))
        );
      }
    }
  }
}

export const feishuMessageTaskHandler = new FeishuMessageTaskHandler();
