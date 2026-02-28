/**
 * 任务处理器基础结构
 * 定义任务处理器的接口和基础实现
 */

import { Job } from 'bullmq';
import { TaskData, TaskResult } from '../queue/types.js';

export interface TaskHandler<T extends TaskData = TaskData> {
  taskType: string;
  handle(job: Job<T>): Promise<TaskResult>;
}

export abstract class BaseTaskHandler<T extends TaskData = TaskData> implements TaskHandler<T> {
  abstract taskType: string;

  abstract handle(job: Job<T>): Promise<TaskResult>;

  protected async withTimeout<R>(promise: Promise<R>, timeoutMs: number): Promise<R> {
    return Promise.race([
      promise,
      new Promise<R>((_, reject) => {
        setTimeout(() => reject(new Error(`Task timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  }

  protected createSuccessResult(output: unknown, duration?: number): TaskResult {
    return {
      success: true,
      output,
      duration,
    };
  }

  protected createErrorResult(error: string, duration?: number): TaskResult {
    return {
      success: false,
      error,
      duration,
    };
  }
}
