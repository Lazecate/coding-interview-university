/**
 * 知识库 Worker
 * 处理文档：解析 → 分块 → embedding → 入库
 */

import { Worker, Job } from 'bullmq';
import { readFileSync } from 'fs';
import path from 'path';
import { redisConnection } from '../queue/config.js';
import { chunkText } from '../embedding/chunker.js';
import { embed } from '../embedding/embedding.service.js';
import { vectorStore } from '../embedding/vector-store.js';
import { knowledgeService } from '../services/knowledge.service.js';
import { documentParser } from '../executors/builtin/document_parser.js';
import type { KnowledgeTaskData } from '../queue/knowledge.queue.js';

let knowledgeWorker: Worker | null = null;

const TEXT_EXTENSIONS = ['.txt', '.md', '.csv', '.json', '.xml', '.yaml', '.yml', '.html', '.htm'];

/**
 * 提取文档文本内容
 * 纯文本类直接读取，PDF/Word 通过 document_parser 解析
 */
async function extractText(filepath: string): Promise<string> {
  const ext = path.extname(filepath).toLowerCase();

  if (TEXT_EXTENSIONS.includes(ext)) {
    return readFileSync(filepath, 'utf-8');
  }

  // PDF、Word 等复杂格式通过 document_parser 解析
  const result = await documentParser({
    filePath: filepath,
    filename: path.basename(filepath),
    parseContent: true,
  });

  if (!result.success) {
    throw new Error(`Document parsing failed: ${result.error || 'Unknown error'}`);
  }

  // document_parser 返回的 parsed 对象中包含 text 字段
  const parsed = result.parsed as Record<string, unknown> | undefined;
  if (parsed?.text && typeof parsed.text === 'string') {
    return parsed.text;
  }
  if (parsed?.content && typeof parsed.content === 'string') {
    return parsed.content;
  }

  // 如果 parsed 中没有 text，尝试拼接所有 pages
  if (parsed?.pages && Array.isArray(parsed.pages)) {
    return (parsed.pages as string[]).join('\n\n');
  }

  throw new Error('Document parser returned no text content');
}

async function processDocumentJob(job: Job<KnowledgeTaskData>): Promise<void> {
  const { documentId, knowledgeBaseId, filepath } = job.data;

  console.log(`[KnowledgeWorker] Processing document ${documentId}`);
  await knowledgeService.updateDocumentStatus(documentId, 'processing');

  try {
    const doc = await knowledgeService.getDocument(documentId);
    if (!doc) throw new Error(`Document ${documentId} not found`);

    // 1. 提取文本
    const text = await extractText(filepath);
    if (!text || text.trim().length === 0) {
      throw new Error('Document has no text content');
    }

    // 2. 分块
    const kb = await knowledgeService.getBaseById(knowledgeBaseId);
    const kbConfig = (kb?.config as Record<string, unknown>) || {};
    const chunks = chunkText(text, {
      chunkSize: (kbConfig.chunkSize as number) || 512,
      overlap: (kbConfig.overlap as number) || 64,
    });

    console.log(`[KnowledgeWorker] Document ${documentId}: ${text.length} chars → ${chunks.length} chunks`);

    // 3. 批量 embedding + 入库（每批 20 条）
    for (let i = 0; i < chunks.length; i += 20) {
      const batch = chunks.slice(i, i + 20);
      const vectors = await embed(batch);

      await vectorStore.insertBatch(
        batch.map((content, j) => ({
          sourceType: 'knowledge' as const,
          sourceId: documentId,
          knowledgeBaseId,
          chunkIndex: i + j,
          content,
          embedding: vectors[j],
          metadata: {
            filename: doc.filename,
            chunkTotal: chunks.length,
          },
        }))
      );

      // 更新进度
      await job.updateProgress(Math.round(((i + batch.length) / chunks.length) * 100));
    }

    // 4. 更新状态
    await knowledgeService.updateDocumentStatus(documentId, 'ready', {
      chunkCount: chunks.length,
    });

    console.log(`[KnowledgeWorker] Document ${documentId} completed: ${chunks.length} chunks`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[KnowledgeWorker] Document ${documentId} failed:`, errorMsg);
    await knowledgeService.updateDocumentStatus(documentId, 'failed', { error: errorMsg });
    throw error; // 让 BullMQ 处理重试
  }
}

export function startKnowledgeWorker(): Worker {
  if (knowledgeWorker) return knowledgeWorker;

  knowledgeWorker = new Worker('knowledge', processDocumentJob, {
    connection: redisConnection,
    concurrency: 2,
  });

  knowledgeWorker.on('completed', (job) => {
    console.log(`[KnowledgeWorker] Job ${job.id} completed`);
  });

  knowledgeWorker.on('failed', (job, error) => {
    console.error(`[KnowledgeWorker] Job ${job?.id} failed:`, error.message);
  });

  console.log('[KnowledgeWorker] Started');
  return knowledgeWorker;
}

export function stopKnowledgeWorker(): void {
  if (knowledgeWorker) {
    knowledgeWorker.close();
    knowledgeWorker = null;
    console.log('[KnowledgeWorker] Stopped');
  }
}
