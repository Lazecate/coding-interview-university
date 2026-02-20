import type { FastifyInstance } from 'fastify';
import { sessionService } from '../../services/session.service.js';
import { messageService } from '../../services/message.service.js';
import { chatService } from '../../services/chat.service.js';
import type { CreateSessionRequest } from '../../models/agent.types.js';

export async function sessionRoutes(app: FastifyInstance) {
  app.get('/api/sessions', async (_request, reply) => {
    const sessions = await sessionService.list();
    return reply.send(sessions);
  });

  app.post('/api/sessions', async (request, reply) => {
    const body = request.body as CreateSessionRequest;
    const session = await sessionService.create(body);
    return reply.code(201).send(session);
  });

  app.get('/api/sessions/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const session = await sessionService.getById(params.id);

    if (!session) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    return reply.send(session);
  });

  app.delete('/api/sessions/:id', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const session = await sessionService.delete(params.id);
      return reply.send(session);
    } catch {
      return reply.code(404).send({ error: 'Session not found' });
    }
  });

  app.get('/api/sessions/:id/messages', async (request, reply) => {
    const params = request.params as { id: string };
    const query = request.query as { skip?: string; take?: string };

    const result = await messageService.listBySession(params.id, {
      skip: query.skip ? parseInt(query.skip, 10) : undefined,
      take: query.take ? parseInt(query.take, 10) : undefined,
    });

    return reply.send(result);
  });

  app.post('/api/sessions/:id/messages', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as { 
      content: string; 
      stream?: boolean;
      files?: Array<{ name: string; path: string }>;
    };

    app.log.info({ sessionId: params.id, body }, 'Received message request');

    const session = await sessionService.getById(params.id);
    if (!session) {
      app.log.error({ sessionId: params.id }, 'Session not found');
      return reply.code(404).send({ error: 'Session not found' });
    }

    if (body.stream) {
      reply.raw.setHeader('Content-Type', 'text/event-stream');
      reply.raw.setHeader('Cache-Control', 'no-cache');
      reply.raw.setHeader('Connection', 'keep-alive');

      try {
        for await (const chunk of chatService.chatStream(session.agentId, {
          sessionId: params.id,
          message: body.content,
          files: body.files,
        })) {
          reply.raw.write(`data: ${JSON.stringify(chunk)}\n\n`);
        }
        reply.raw.end();
      } catch (error) {
        app.log.error({ error }, 'Stream chat error');
        reply.raw.write(`data: ${JSON.stringify({ error: (error as Error).message })}\n\n`);
        reply.raw.end();
      }
      return;
    }

    try {
      app.log.info({ agentId: session.agentId, message: body.content }, 'Calling chat service');
      
      const response = await chatService.chat(session.agentId, {
        sessionId: params.id,
        message: body.content,
        files: body.files,
      });

      app.log.info({ response }, 'Chat response received');

      return reply.send({
        id: response.messageId,
        role: 'agent',
        content: response.content,
        sessionId: response.sessionId,
        timestamp: new Date(),
      });
    } catch (error) {
      app.log.error({ error }, 'Chat error');
      return reply.code(500).send({ error: (error as Error).message });
    }
  });

  app.post('/api/sessions/:id/end', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const session = await sessionService.end(params.id);
      return reply.send(session);
    } catch {
      return reply.code(404).send({ error: 'Session not found' });
    }
  });
}
