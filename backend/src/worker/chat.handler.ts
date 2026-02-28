/**
 * 聊天任务处理器
 * 处理聊天类型的任务
 */

import { Job } from 'bullmq';
import { Prisma } from '@prisma/client';
import { BaseTaskHandler } from './base.handler.js';
import { ChatTaskData, TaskResult } from '../queue/types.js';
import { TASK_PROCESSING_CONFIG } from '../queue/config.js';
import { chatService } from '../services/chat.service.js';
import { updateTaskStatus } from '../queue/task.queue.js';

export class ChatTaskHandler extends BaseTaskHandler<ChatTaskData> {
  taskType = 'chat';

  async handle(job: Job<ChatTaskData>): Promise<TaskResult> {
    const startTime = Date.now();
    const data = job.data;

    console.log(`[ChatTaskHandler] Processing task ${job.id} for agent ${data.agentId}`);

    try {
      await updateTaskStatus(job.id!, 'active', { startedAt: new Date() });

      const result = await this.withTimeout(
        this.processChat(data),
        TASK_PROCESSING_CONFIG.taskTimeout
      );

      const duration = Date.now() - startTime;
      await updateTaskStatus(job.id!, 'completed', {
        result: result.output as Prisma.InputJsonValue,
        completedAt: new Date(),
        duration,
      });

      console.log(`[ChatTaskHandler] Task ${job.id} completed in ${duration}ms`);
      return this.createSuccessResult(result.output, duration);
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      console.error(`[ChatTaskHandler] Task ${job.id} failed:`, errorMessage);

      await updateTaskStatus(job.id!, 'failed', {
        error: errorMessage,
        completedAt: new Date(),
        duration,
      });

      return this.createErrorResult(errorMessage, duration);
    }
  }

  private async processChat(data: ChatTaskData): Promise<TaskResult> {
    const chatRequest = {
      message: data.message,
      sessionId: data.sessionId,
      files: data.files?.map((f) => ({
        name: f.fileName,
        path: f.fileKey,
      })),
    };

    const response = await chatService.chat(data.agentId, chatRequest);

    return {
      success: true,
      output: {
        sessionId: response.sessionId,
        messageId: response.messageId,
        content: response.content,
        reasoningContent: response.reasoningContent,
        usage: response.usage,
      },
    };
  }
}

export const chatTaskHandler = new ChatTaskHandler();
