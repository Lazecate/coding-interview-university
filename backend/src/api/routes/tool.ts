import type { FastifyInstance } from 'fastify';
import { toolService } from '../../services/tool.service.js';
import { toolExecutor } from '../../executors/tool.executor.js';
import { toolRegistry } from '../../executors/tool.registry.js';
import type { CreateToolRequest, UpdateToolRequest, ToolExecutionRequest, ToolCategory } from '../../models/tool.types.js';

const VALID_TOOL_CATEGORIES: ToolCategory[] = ['data', 'compute', 'integration', 'system', 'file', 'network'];

function sanitizeError(error: unknown): string {
  if (process.env.NODE_ENV === 'production') return 'Internal server error';
  return error instanceof Error ? error.message : 'Unknown error';
}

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
      return reply.code(400).send({ error: sanitizeError(error) });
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

    const skip = query.skip ? parseInt(query.skip, 10) : undefined;
    const take = query.take ? parseInt(query.take, 10) : undefined;

    if (skip !== undefined && (isNaN(skip) || skip < 0)) {
      return reply.code(400).send({ error: 'Invalid skip parameter' });
    }
    if (take !== undefined && (isNaN(take) || take < 1)) {
      return reply.code(400).send({ error: 'Invalid take parameter' });
    }

    const category = query.category && VALID_TOOL_CATEGORIES.includes(query.category as ToolCategory)
      ? query.category as ToolCategory : undefined;

    const result = await toolService.list({
      category,
      status: query.status,
      skip,
      take,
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
      return reply.code(404).send({ error: sanitizeError(error) });
    }
  });

  /**
   * 删除 Tool
   */
  app.delete('/api/tools/:id', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const tool = await toolService.getById(params.id);
      
      if (!tool) {
        return reply.code(404).send({ error: 'Tool not found' });
      }
      
      // 获取工具配置以检查执行类型
      const config = tool.config as any;
      const executionType = config.execution?.type;
      
      // 只允许删除非内置工具
      if (executionType === 'builtin') {
        return reply.code(400).send({ error: 'Cannot delete builtin tool. Only plugin/python tools can be deleted.' });
      }
      
      // 从数据库删除
      await toolService.delete(params.id);
      
      // 从内存注册表中清除
      toolRegistry.unregister(params.id);
      
      // 根据执行类型从相应的注册表中删除
      if (executionType === 'plugin') {
        toolRegistry.unregisterPlugin(params.id);
      }
      // python 类型的工具不需要从 pluginFunctions 中删除
      // 因为它们是通过 PythonExecutor 动态执行的
      
      console.log(`[ToolRoutes] Deleted tool: ${params.id}, type: ${executionType}`);
      
      return reply.code(204).send();
    } catch (error) {
      return reply.code(404).send({ error: sanitizeError(error) });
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
