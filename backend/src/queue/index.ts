/**
 * 队列初始化
 * 创建和管理 BullMQ 队列实例
 */

import { Queue, QueueEvents } from 'bullmq';
import { defaultQueueOptions, QUEUE_CONFIG } from './config.js';

const globalForQueue = globalThis as unknown as {
  taskQueue: Queue | undefined;
  taskQueueEvents: QueueEvents | undefined;
};

/**
 * 任务队列实例
 * 用于添加任务到队列
 */
export const taskQueue = globalForQueue.taskQueue ?? new Queue(QUEUE_CONFIG.TASK_QUEUE.name, defaultQueueOptions);

/**
 * 队列事件监听器
 * 用于监听任务状态变化
 */
export const taskQueueEvents = globalForQueue.taskQueueEvents ?? new QueueEvents(QUEUE_CONFIG.TASK_QUEUE.name, {
  connection: defaultQueueOptions.connection,
});

if (process.env.NODE_ENV !== 'production') {
  globalForQueue.taskQueue = taskQueue;
  globalForQueue.taskQueueEvents = taskQueueEvents;
}

/**
 * 关闭队列连接
 */
export async function closeQueue(): Promise<void> {
  await Promise.all([taskQueue.close(), taskQueueEvents.close()]);
  console.log('[Queue] Connections closed gracefully');
}

/**
 * 检查队列状态
 */
export async function checkQueueStatus(): Promise<{
  isHealthy: boolean;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}> {
  try {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      taskQueue.getWaitingCount(),
      taskQueue.getActiveCount(),
      taskQueue.getCompletedCount(),
      taskQueue.getFailedCount(),
      taskQueue.getDelayedCount(),
    ]);

    return {
      isHealthy: true,
      waiting,
      active,
      completed,
      failed,
      delayed,
    };
  } catch (error) {
    console.error('[Queue] Health check failed:', error);
    return {
      isHealthy: false,
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
    };
  }
}

/**
 * 清理已完成和失败的任务
 */
export async function cleanQueue(): Promise<void> {
  await taskQueue.clean(0, 100, 'completed');
  await taskQueue.clean(0, 100, 'failed');
  console.log('[Queue] Cleaned completed and failed jobs');
}

export { QUEUE_CONFIG };
