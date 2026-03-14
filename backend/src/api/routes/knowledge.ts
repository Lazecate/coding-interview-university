/**
 * 知识库 API 路由
 */
import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { createWriteStream, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { pipeline } from 'stream/promises';
import { knowledgeService } from '../../services/knowledge.service.js';
import { addKnowledgeTask } from '../../queue/knowledge.queue.js';
import { vectorStore } from '../../embedding/vector-store.js';

const KB_UPLOAD_DIR = join(process.cwd(), 'uploads', 'knowledge');

if (!existsSync(KB_UPLOAD_DIR)) {
  mkdirSync(KB_UPLOAD_DIR, { recursive: true });
}

function sanitizeError(error: unknown): string {
  if (process.env.NODE_ENV === 'production') return 'Internal server error';
  return error instanceof Error ? error.message : 'Unknown error';
}

export async function knowledgeRoutes(app: FastifyInstance) {
  await app.register(multipart, {
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  });

  // ========== 知识库 ==========

  app.get('/api/knowledge-bases', async (_request, reply) => {
    const bases = await knowledgeService.listBases();
    return reply.send(bases);
  });

  app.get('/api/knowledge-bases/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const base = await knowledgeService.getBaseById(params.id);
    if (!base) return reply.code(404).send({ error: 'Knowledge base not found' });
    return reply.send(base);
  });

  app.post('/api/knowledge-bases', async (request, reply) => {
    const body = request.body as { name?: string; description?: string; config?: Record<string, unknown> };
    if (!body.name || typeof body.name !== 'string') {
      return reply.code(400).send({ error: 'name is required' });
    }
    try {
      const base = await knowledgeService.createBase(body as { name: string; description?: string });
      return reply.code(201).send(base);
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });

  app.put('/api/knowledge-bases/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as { name?: string; description?: string; status?: string };
    try {
      const base = await knowledgeService.updateBase(params.id, body);
      return reply.send(base);
    } catch (error) {
      return reply.code(404).send({ error: sanitizeError(error) });
    }
  });

  app.delete('/api/knowledge-bases/:id', async (request, reply) => {
    const params = request.params as { id: string };
    try {
      // 先删向量数据，再删知识库（cascade 删文档）
      await vectorStore.deleteByKnowledgeBase(params.id);
      await knowledgeService.deleteBase(params.id);
      return reply.code(204).send();
    } catch (error) {
      return reply.code(404).send({ error: sanitizeError(error) });
    }
  });

  // ========== 文档管理 ==========

  app.get('/api/knowledge-bases/:id/documents', async (request, reply) => {
    const params = request.params as { id: string };
    const docs = await knowledgeService.listDocuments(params.id);
    return reply.send(docs);
  });

  app.post('/api/knowledge-bases/:id/documents', async (request, reply) => {
    const params = request.params as { id: string };

    const base = await knowledgeService.getBaseById(params.id);
    if (!base) return reply.code(404).send({ error: 'Knowledge base not found' });

    const data = await request.file();
    if (!data) return reply.code(400).send({ error: 'File is required' });

    const filename = `${Date.now()}-${data.filename}`;
    const filepath = join(KB_UPLOAD_DIR, filename);
    await pipeline(data.file, createWriteStream(filepath));

    const doc = await knowledgeService.createDocument({
      knowledgeBaseId: params.id,
      filename: data.filename,
      filepath,
      fileSize: data.file.bytesRead,
      mimeType: data.mimetype,
    });

    // 异步处理文档（分块 + embedding）
    await addKnowledgeTask({
      documentId: doc.id,
      knowledgeBaseId: params.id,
      filepath,
    });

    return reply.code(201).send(doc);
  });

  app.delete('/api/knowledge-bases/:kbId/documents/:docId', async (request, reply) => {
    const params = request.params as { kbId: string; docId: string };
    try {
      await vectorStore.deleteBySource('knowledge', params.docId);
      await knowledgeService.deleteDocument(params.docId);
      return reply.code(204).send();
    } catch (error) {
      return reply.code(404).send({ error: sanitizeError(error) });
    }
  });

  // ========== 检索测试 ==========

  app.post('/api/knowledge-bases/:id/search', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as { query: string; topK?: number };

    if (!body.query) return reply.code(400).send({ error: 'query is required' });

    try {
      const { embed } = await import('../../embedding/embedding.service.js');
      const queryVector = await embed([body.query]);

      const results = await vectorStore.hybridSearch({
        embedding: queryVector[0],
        query: body.query,
        knowledgeBaseIds: [params.id],
        sourceType: 'knowledge',
        topK: body.topK || 5,
        threshold: 0.5,
      });

      return reply.send({ results });
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });
}
