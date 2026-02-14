import type { FastifyInstance } from 'fastify';
import { conversationService } from '../../services/conversation.service.js';

export async function conversationRoutes(app: FastifyInstance) {
  app.get('/api/conversations', async (request, reply) => {
    const query = request.query as { agentId?: string };
    const conversations = await conversationService.list(query.agentId);
    return reply.send(conversations);
  });

  app.get('/api/conversations/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const conversation = await conversationService.getById(params.id);

    if (!conversation) {
      return reply.code(404).send({ error: 'Conversation not found' });
    }

    return reply.send(conversation);
  });

  app.post('/api/conversations', async (request, reply) => {
    const body = request.body as { agentId: string; title?: string };
    const conversation = await conversationService.create(body);
    return reply.code(201).send(conversation);
  });

  app.put('/api/conversations/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as { title?: string; status?: string };

    try {
      const conversation = await conversationService.update(params.id, body);
      return reply.send(conversation);
    } catch {
      return reply.code(404).send({ error: 'Conversation not found' });
    }
  });

  app.delete('/api/conversations/:id', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const conversation = await conversationService.delete(params.id);
      return reply.send(conversation);
    } catch {
      return reply.code(404).send({ error: 'Conversation not found' });
    }
  });

  app.post('/api/conversations/:id/generate-title', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const title = await conversationService.generateTitle(params.id);
      return reply.send({ title });
    } catch {
      return reply.code(404).send({ error: 'Conversation not found' });
    }
  });
}
