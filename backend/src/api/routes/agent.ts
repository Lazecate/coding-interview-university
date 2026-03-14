import type { FastifyInstance } from 'fastify';
import { agentService } from '../../services/agent.service.js';
import { chatService } from '../../services/chat.service.js';
import { addChatTask, getTaskStatus, getAgentTaskStats, TASK_PRIORITY } from '../../queue/task.queue.js';
import type { CreateAgentRequest, UpdateAgentRequest, ChatRequest } from '../../models/agent.types.js';

const VALID_AGENT_TYPES = ['chat', 'tool', 'skill', 'system_agent'] as const;
const VALID_AGENT_STATUSES = ['created', 'active', 'suspended', 'terminated'] as const;

function sanitizeError(error: unknown): string {
  if (process.env.NODE_ENV === 'production') return 'Internal server error';
  return error instanceof Error ? error.message : 'Unknown error';
}

/**
 * 注册 Agent API 路由
 */
export async function agentRoutes(app: FastifyInstance) {
  /**
   * 创建 Agent
   */
  app.post('/api/agents', async (request, reply) => {
    const body = request.body as CreateAgentRequest;
    const agent = await agentService.create(body);
    return reply.code(201).send(agent);
  });

  /**
   * 获取 Agent 列表
   */
  app.get('/api/agents', async (request, reply) => {
    const query = request.query as {
      type?: string;
      status?: string;
      skip?: string;
      take?: string;
    };

    const type = query.type && VALID_AGENT_TYPES.includes(query.type as typeof VALID_AGENT_TYPES[number])
      ? query.type as typeof VALID_AGENT_TYPES[number] : undefined;
    const status = query.status && VALID_AGENT_STATUSES.includes(query.status as typeof VALID_AGENT_STATUSES[number])
      ? query.status as typeof VALID_AGENT_STATUSES[number] : undefined;
    const skip = query.skip ? parseInt(query.skip, 10) : undefined;
    const take = query.take ? parseInt(query.take, 10) : undefined;

    if (skip !== undefined && (isNaN(skip) || skip < 0)) {
      return reply.code(400).send({ error: 'Invalid skip parameter' });
    }
    if (take !== undefined && (isNaN(take) || take < 1)) {
      return reply.code(400).send({ error: 'Invalid take parameter' });
    }

    const result = await agentService.list({ type, status, skip, take });

    return reply.send(result);
  });

  /**
   * 获取单个 Agent
   */
  app.get('/api/agents/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const agent = await agentService.getById(params.id);

    if (!agent) {
      return reply.code(404).send({ error: 'Agent not found' });
    }

    return reply.send(agent);
  });

  /**
   * 更新 Agent
   */
  app.put('/api/agents/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as UpdateAgentRequest;

    try {
      const agent = await agentService.update(params.id, body);
      return reply.send(agent);
    } catch (error) {
      return reply.code(404).send({ error: 'Agent not found' });
    }
  });

  /**
   * 删除 Agent
   */
  app.delete('/api/agents/:id', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      await agentService.delete(params.id);
      return reply.code(204).send();
    } catch (error) {
      return reply.code(404).send({ error: 'Agent not found' });
    }
  });

  /**
   * Agent 对话
   */
  app.post('/api/agents/:id/chat', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as ChatRequest;

    try {
      const response = await chatService.chat(params.id, body);
      return reply.send(response);
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });

  /**
   * Agent 流式对话
   */
  app.post('/api/agents/:id/chat/stream', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as ChatRequest;

    reply.raw.setHeader('Content-Type', 'text/event-stream');
    reply.raw.setHeader('Cache-Control', 'no-cache');
    reply.raw.setHeader('Connection', 'keep-alive');

    try {
      for await (const chunk of chatService.chatStream(params.id, body)) {
        const data = JSON.stringify(chunk);
        reply.raw.write(`data: ${data}\n\n`);
      }
      reply.raw.end();
    } catch (error) {
      reply.raw.write(`data: ${JSON.stringify({ error: sanitizeError(error) })}\n\n`);
      reply.raw.end();
    }
  });

  /**
   * Agent 异步对话（通过任务队列）
   * 返回任务 ID，客户端可轮询任务状态
   */
  app.post('/api/agents/:id/chat/async', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as ChatRequest & { priority?: number };

    try {
      const result = await addChatTask(
        {
          agentId: params.id,
          sessionId: body.sessionId,
          message: body.message,
          files: body.files?.map((f) => ({
            fileKey: f.path,
            fileName: f.name,
          })),
        },
        { priority: body.priority ?? TASK_PRIORITY.NORMAL }
      );

      return reply.code(202).send({
        taskId: result.jobId,
        dbTaskId: result.dbTaskId,
        status: 'pending',
        message: 'Task submitted successfully',
      });
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });

  /**
   * 获取任务状态
   */
  app.get('/api/tasks/:taskId', async (request, reply) => {
    const params = request.params as { taskId: string };

    try {
      const status = await getTaskStatus(params.taskId);
      if (!status.dbTask) {
        return reply.code(404).send({ error: 'Task not found' });
      }
      return reply.send(status.dbTask);
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });

  /**
   * 获取 Agent 任务统计
   */
  app.get('/api/agents/:id/tasks/stats', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const stats = await getAgentTaskStats(params.id);
      return reply.send(stats);
    } catch (error) {
      return reply.code(400).send({ error: sanitizeError(error) });
    }
  });
}
