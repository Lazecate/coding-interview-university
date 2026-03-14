/**
 * 全局记忆 API 路由
 */
import type { FastifyInstance } from 'fastify';
import { globalMemoryService } from '../../services/global-memory.service.js';

const VALID_CATEGORIES = ['rules', 'brand', 'organization', 'custom'];
const VALID_SCOPES = ['global', 'group'];

function sanitizeError(error: unknown): string {
  if (process.env.NODE_ENV === 'production') return 'Internal server error';
  return error instanceof Error ? error.message : 'Unknown error';
}

export async function globalMemoryRoutes(app: FastifyInstance) {
  /**
   * 获取全局记忆列表
   */
  app.get('/api/global-memories', async (_request, reply) => {
    const memories = await globalMemoryService.list();
    return reply.send(memories);
  });

  /**
   * 获取单个全局记忆
   */
  app.get('/api/global-memories/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const memory = await globalMemoryService.getById(params.id);
    if (!memory) {
      return reply.code(404).send({ error: 'Global memory not found' });
    }
    return reply.send(memory);
  });

  /**
   * 创建全局记忆
   */
  app.post('/api/global-memories', async (request, reply) => {
    const body = request.body as {
      name?: string;
      category?: string;
      content?: string;
      scope?: string;
      agentIds?: string[];
      priority?: number;
    };

    if (!body.name || typeof body.name !== 'string') {
      return reply.code(400).send({ error: 'name is required' });
    }
    if (!body.category || !VALID_CATEGORIES.includes(body.category)) {
      return reply.code(400).send({ error: `category must be one of: ${VALID_CATEGORIES.join(', ')}` });
    }
    if (!body.content || typeof body.content !== 'string') {
      return reply.code(400).send({ error: 'content is required' });
    }
    if (body.scope && !VALID_SCOPES.includes(body.scope)) {
      return reply.code(400).send({ error: `scope must be one of: ${VALID_SCOPES.join(', ')}` });
    }
    if (body.agentIds !== undefined && (!Array.isArray(body.agentIds) || !body.agentIds.every((id: unknown) => typeof id === 'string'))) {
      return reply.code(400).send({ error: 'agentIds must be a string array' });
    }
    if (body.scope === 'group' && (!body.agentIds || body.agentIds.length === 0)) {
      return reply.code(400).send({ error: 'agentIds is required when scope is group' });
    }

    try {
      const memory = await globalMemoryService.create({
        name: body.name,
        category: body.category,
        content: body.content,
        scope: body.scope,
        agentIds: body.agentIds,
        priority: body.priority,
      });
      return reply.code(201).send(memory);
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });

  /**
   * 更新全局记忆
   */
  app.put('/api/global-memories/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as {
      name?: string;
      category?: string;
      content?: string;
      scope?: string;
      agentIds?: string[];
      priority?: number;
      enabled?: boolean;
    };

    if (body.category && !VALID_CATEGORIES.includes(body.category)) {
      return reply.code(400).send({ error: `category must be one of: ${VALID_CATEGORIES.join(', ')}` });
    }
    if (body.scope && !VALID_SCOPES.includes(body.scope)) {
      return reply.code(400).send({ error: `scope must be one of: ${VALID_SCOPES.join(', ')}` });
    }
    if (body.agentIds !== undefined && (!Array.isArray(body.agentIds) || !body.agentIds.every((id: unknown) => typeof id === 'string'))) {
      return reply.code(400).send({ error: 'agentIds must be a string array' });
    }
    if (body.scope === 'group' && body.agentIds && body.agentIds.length === 0) {
      return reply.code(400).send({ error: 'agentIds cannot be empty when scope is group' });
    }

    try {
      const memory = await globalMemoryService.update(params.id, body);
      return reply.send(memory);
    } catch (error) {
      return reply.code(404).send({ error: sanitizeError(error) });
    }
  });

  /**
   * 删除全局记忆
   */
  app.delete('/api/global-memories/:id', async (request, reply) => {
    const params = request.params as { id: string };
    try {
      await globalMemoryService.delete(params.id);
      return reply.code(204).send();
    } catch (error) {
      return reply.code(404).send({ error: sanitizeError(error) });
    }
  });

  /**
   * 批量排序
   */
  app.post('/api/global-memories/reorder', async (request, reply) => {
    const body = request.body as { ids: string[] };
    if (!Array.isArray(body.ids) || body.ids.length === 0) {
      return reply.code(400).send({ error: 'ids array is required' });
    }
    try {
      await globalMemoryService.reorder(body.ids);
      return reply.send({ success: true });
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });
}
