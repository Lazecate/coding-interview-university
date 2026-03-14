/**
 * 记忆 Worker
 * 处理对话摘要生成 + embedding 存储
 */

import { Worker, Job } from 'bullmq';
import { redisConnection } from '../queue/config.js';
import { summarizeConversation } from '../embedding/summarizer.js';
import { embed } from '../embedding/embedding.service.js';
import { vectorStore } from '../embedding/vector-store.js';
import type { MemoryTaskData } from '../queue/memory.queue.js';

let memoryWorker: Worker | null = null;

async function processMemoryJob(job: Job<MemoryTaskData>): Promise<void> {
  const { agentId, sessionId, messages } = job.data;

  console.log(`[MemoryWorker] Processing memory for agent ${agentId}, session ${sessionId}, ${messages.length} messages`);

  // 1. 用 LLM 生成摘要
  const summary = await summarizeConversation(messages, agentId);
  console.log(`[MemoryWorker] Generated summary (${summary.length} chars): ${summary.substring(0, 100)}...`);

  // 2. Embedding
  const vectors = await embed([summary]);
  console.log(`[MemoryWorker] Generated embedding vector (${vectors[0].length} dimensions)`);

  // 3. 存入 pgvector
  await vectorStore.insert({
    agentId,
    sourceType: 'conversation',
    sourceId: sessionId,
    content: summary,
    embedding: vectors[0],
    metadata: {
      messageCount: messages.length,
      createdAt: new Date().toISOString(),
    },
  });

  console.log(`[MemoryWorker] Stored memory for agent ${agentId}`);
}

export function startMemoryWorker(): Worker {
  if (memoryWorker) return memoryWorker;

  memoryWorker = new Worker('memory', processMemoryJob, {
    connection: redisConnection,
    concurrency: 1,
    limiter: {
      max: 5,
      duration: 60000, // 每分钟最多 5 个任务
    },
  });

  memoryWorker.on('completed', (job) => {
    console.log(`[MemoryWorker] Job ${job.id} completed`);
  });

  memoryWorker.on('failed', (job, error) => {
    console.error(`[MemoryWorker] Job ${job?.id} failed:`, error.message);
  });

  console.log('[MemoryWorker] Started');
  return memoryWorker;
}

export function stopMemoryWorker(): void {
  if (memoryWorker) {
    memoryWorker.close();
    memoryWorker = null;
    console.log('[MemoryWorker] Stopped');
  }
}
