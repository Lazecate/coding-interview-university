import type { FastifyInstance } from 'fastify';
import { agentService } from '../../services/agent.service.js';
import { chatService } from '../../services/chat.service.js';
import type { CreateAgentRequest, UpdateAgentRequest, ChatRequest } from '../../models/agent.types.js';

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

    const result = await agentService.list({
      type: query.type as any,
      status: query.status as any,
      skip: query.skip ? parseInt(query.skip, 10) : undefined,
      take: query.take ? parseInt(query.take, 10) : undefined,
    });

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
      const message = error instanceof Error ? error.message : 'Unknown error';
      return reply.code(400).send({ error: message });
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
      const message = error instanceof Error ? error.message : 'Unknown error';
      reply.raw.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      reply.raw.end();
    }
  });
}
