import type { FastifyInstance } from 'fastify';
import { toolService } from '../../services/tool.service.js';
import { toolExecutor } from '../../executors/tool.executor.js';
import type { CreateToolRequest, UpdateToolRequest, ToolExecutionRequest } from '../../models/tool.types.js';

/**
 * 注册 Tool API 路由
 */
export async function toolRoutes(app: FastifyInstance) {
  /**
   * 创建 Tool
   */
  app.post('/api/tools', async (request, reply) => {
    const body = request.body as CreateToolRequest;
    try {
      const tool = await toolService.create(body);
      return reply.code(201).send(tool);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return reply.code(400).send({ error: message });
    }
  });

  /**
   * 获取 Tool 列表
   */
  app.get('/api/tools', async (request, reply) => {
    const query = request.query as {
      category?: string;
      status?: string;
      skip?: string;
      take?: string;
    };

    const result = await toolService.list({
      category: query.category as any,
      status: query.status,
      skip: query.skip ? parseInt(query.skip, 10) : undefined,
      take: query.take ? parseInt(query.take, 10) : undefined,
    });

    return reply.send(result);
  });

  /**
   * 获取单个 Tool
   */
  app.get('/api/tools/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const tool = await toolService.getById(params.id);

    if (!tool) {
      return reply.code(404).send({ error: 'Tool not found' });
    }

    return reply.send(tool);
  });

  /**
   * 更新 Tool
   */
  app.put('/api/tools/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as UpdateToolRequest;

    try {
      const tool = await toolService.update(params.id, body);
      return reply.send(tool);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return reply.code(404).send({ error: message });
    }
  });

  /**
   * 删除 Tool
   */
  app.delete('/api/tools/:id', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      await toolService.delete(params.id);
      return reply.code(204).send();
    } catch (error) {
      return reply.code(404).send({ error: 'Tool not found' });
    }
  });

  /**
   * 执行 Tool
   */
  app.post('/api/tools/:id/execute', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as { input: Record<string, unknown>; agentId?: string; sessionId?: string };

    const executionRequest: ToolExecutionRequest = {
      toolId: params.id,
      input: body.input || {},
      agentId: body.agentId,
      sessionId: body.sessionId,
    };

    const result = await toolExecutor.execute(executionRequest);

    if (!result.success) {
      return reply.code(400).send(result);
    }

    return reply.send(result);
  });

  /**
   * 启用 Tool
   */
  app.post('/api/tools/:id/enable', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const tool = await toolService.enable(params.id);
      return reply.send(tool);
    } catch (error) {
      return reply.code(404).send({ error: 'Tool not found' });
    }
  });

  /**
   * 禁用 Tool
   */
  app.post('/api/tools/:id/disable', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const tool = await toolService.disable(params.id);
      return reply.send(tool);
    } catch (error) {
      return reply.code(404).send({ error: 'Tool not found' });
    }
  });
}
