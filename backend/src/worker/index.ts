/**
 * Worker 入口
 * 初始化任务处理器并启动 Worker
 */

import { Worker, Job } from 'bullmq';
import { TaskHandler } from './base.handler.js';
import { chatTaskHandler } from './chat.handler.js';
import { feishuMessageTaskHandler, notifyBotTaskHandler } from './feishu.handler.js';
import { createWorkerOptions, QUEUE_CONFIG } from '../queue/config.js';
import { TaskData, TaskResult } from '../queue/types.js';

const handlers: Map<string, TaskHandler> = new Map();

handlers.set(chatTaskHandler.taskType, chatTaskHandler);
handlers.set(feishuMessageTaskHandler.taskType, feishuMessageTaskHandler);
handlers.set(notifyBotTaskHandler.taskType, notifyBotTaskHandler);

let worker: Worker | null = null;

/**
 * 启动 Worker
 */
export function startWorker(concurrency: number = 1): Worker {
  if (worker) {
    console.log('[Worker] Already running');
    return worker;
  }

  console.log(`[Worker] Starting with concurrency: ${concurrency}`);

  worker = new Worker<TaskData, TaskResult>(
    QUEUE_CONFIG.TASK_QUEUE.name,
    async (job: Job<TaskData>) => {
      console.log(`[Worker] Processing job ${job.id}, type: ${job.name}`);

      const handler = handlers.get(job.name);
      if (!handler) {
        throw new Error(`No handler found for task type: ${job.name}`);
      }

      return handler.handle(job);
    },
    createWorkerOptions(concurrency)
  );

  worker.on('completed', (job: Job<TaskData>, result: TaskResult) => {
    console.log(`[Worker] Job ${job.id} completed, success: ${result.success}`);
  });

  worker.on('failed', (job: Job<TaskData> | undefined, error: Error) => {
    console.error(`[Worker] Job ${job?.id} failed:`, error.message);
  });

  worker.on('error', (error: Error) => {
    console.error('[Worker] Worker error:', error);
  });

  worker.on('stalled', (jobId: string) => {
    console.warn(`[Worker] Job ${jobId} stalled`);
  });

  console.log('[Worker] Started successfully');

  return worker;
}

/**
 * 停止 Worker
 */
export async function stopWorker(): Promise<void> {
  if (!worker) {
    return;
  }

  console.log('[Worker] Stopping...');
  await worker.close();
  worker = null;
  console.log('[Worker] Stopped');
}

/**
 * 注册任务处理器
 */
export function registerHandler(handler: TaskHandler): void {
  handlers.set(handler.taskType, handler);
  console.log(`[Worker] Registered handler for task type: ${handler.taskType}`);
}

/**
 * 获取 Worker 状态
 */
export function getWorkerStatus(): {
  isRunning: boolean;
  registeredHandlers: string[];
} {
  return {
    isRunning: worker !== null,
    registeredHandlers: Array.from(handlers.keys()),
  };
}

export { worker };
