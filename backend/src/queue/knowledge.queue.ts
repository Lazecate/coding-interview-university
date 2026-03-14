/**
 * 知识库文档处理队列
 * 异步处理文档：解析 → 分块 → embedding → 入库
 */

import { Queue } from 'bullmq';
import { defaultQueueOptions } from './config.js';

export interface KnowledgeTaskData {
  documentId: string;
  knowledgeBaseId: string;
  filepath: string;
}

const globalForQueue = globalThis as unknown as {
  knowledgeQueue: Queue | undefined;
};

export const knowledgeQueue = globalForQueue.knowledgeQueue ?? new Queue('knowledge', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 3000,
    },
    removeOnComplete: { count: 100, age: 24 * 3600 },
    removeOnFail: { count: 50, age: 7 * 24 * 3600 },
  },
});

if (process.env.NODE_ENV !== 'production') {
  globalForQueue.knowledgeQueue = knowledgeQueue;
}

export async function addKnowledgeTask(data: KnowledgeTaskData): Promise<string> {
  const job = await knowledgeQueue.add('process-document', data);
  console.log(`[KnowledgeQueue] Added task for document ${data.documentId}`);
  return job.id || '';
}
