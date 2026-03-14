/**
 * 记忆任务队列
 * 异步处理对话摘要 + embedding，不阻塞对话
 */

import { Queue } from 'bullmq';
import { defaultQueueOptions } from './config.js';

export interface MemoryTaskData {
  agentId: string;
  sessionId: string;
  messages: Array<{ role: string; content: string }>;
}

const globalForQueue = globalThis as unknown as {
  memoryQueue: Queue | undefined;
};

export const memoryQueue = globalForQueue.memoryQueue ?? new Queue('memory', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: { count: 200, age: 48 * 3600 },
    removeOnFail: { count: 50, age: 7 * 24 * 3600 },
  },
});

if (process.env.NODE_ENV !== 'production') {
  globalForQueue.memoryQueue = memoryQueue;
}

/**
 * 添加记忆任务（对话结束后异步执行）
 */
export async function addMemoryTask(data: MemoryTaskData): Promise<string> {
  const job = await memoryQueue.add('summarize-and-embed', data, {
    priority: 10, // 低优先级，不影响主流程
  });
  console.log(`[MemoryQueue] Added task for agent ${data.agentId}, session ${data.sessionId}`);
  return job.id || '';
}
