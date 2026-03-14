/**
 * LLM Provider API 路由
 */
import type { FastifyInstance } from 'fastify';
import { llmProviderService } from '../../services/llm-provider.service.js';

export async function llmProviderRoutes(app: FastifyInstance) {
  app.get('/api/llm-providers', async (_request, reply) => {
    const providers = await llmProviderService.list();
    return reply.send(providers);
  });

  app.get('/api/llm-providers/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const provider = await llmProviderService.getById(params.id);

    if (!provider) {
      return reply.code(404).send({ error: 'LLM Provider not found' });
    }

    return reply.send(provider);
  });

  app.post('/api/llm-providers', async (request, reply) => {
    const body = request.body as Record<string, unknown>;

    if (!body.name || typeof body.name !== 'string') {
      return reply.code(400).send({ error: 'name is required and must be a string' });
    }
    if (!body.type || typeof body.type !== 'string') {
      return reply.code(400).send({ error: 'type is required and must be a string' });
    }

    try {
      const provider = await llmProviderService.create({
        name: body.name as string,
        type: body.type as string,
        baseUrl: body.baseUrl as string,
        apiKey: body.apiKey as string | undefined,
        models: body.models as string[],
        embeddingModels: (body.embeddingModels as Array<{ id: string; name: string; dimensions: number }>) || [],
        defaultModel: body.defaultModel as string | undefined,
        defaultEmbeddingModel: body.defaultEmbeddingModel as string | undefined,
        maxTokens: body.maxTokens as number | undefined,
        temperature: body.temperature as number | undefined,
        timeout: body.timeout as number | undefined,
        ollamaConfig: body.ollamaConfig as { numCtx?: number; numGpu?: number; numThread?: number } | undefined,
        providerConfig: body.providerConfig as Record<string, unknown> | undefined,
        isDefault: body.isDefault as boolean | undefined,
        status: body.status as string | undefined,
      });

      return reply.code(201).send(provider);
    } catch (error) {
      return reply.code(400).send({ error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (error as Error).message });
    }
  });

  app.put('/api/llm-providers/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as Record<string, unknown>;

    try {
      const provider = await llmProviderService.update(params.id, {
        name: body.name as string | undefined,
        baseUrl: body.baseUrl as string | undefined,
        apiKey: body.apiKey as string | undefined,
        models: body.models as string[] | undefined,
        embeddingModels: body.embeddingModels as Array<{ id: string; name: string; dimensions: number }> | undefined,
        defaultModel: body.defaultModel as string | undefined,
        defaultEmbeddingModel: body.defaultEmbeddingModel as string | undefined,
        maxTokens: body.maxTokens as number | undefined,
        temperature: body.temperature as number | undefined,
        timeout: body.timeout as number | undefined,
        ollamaConfig: body.ollamaConfig as { numCtx?: number; numGpu?: number; numThread?: number } | undefined,
        providerConfig: body.providerConfig as Record<string, unknown> | undefined,
        isDefault: body.isDefault as boolean | undefined,
        status: body.status as string | undefined,
      });

      return reply.send(provider);
    } catch (error) {
      return reply.code(400).send({ error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (error as Error).message });
    }
  });

  app.delete('/api/llm-providers/:id', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const provider = await llmProviderService.delete(params.id);
      return reply.send(provider);
    } catch {
      return reply.code(404).send({ error: 'LLM Provider not found' });
    }
  });

  app.post('/api/llm-providers/:id/set-default', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const provider = await llmProviderService.setDefault(params.id);
      return reply.send(provider);
    } catch {
      return reply.code(404).send({ error: 'LLM Provider not found' });
    }
  });

  app.get('/api/llm-providers/ollama/models', async (request, reply) => {
    const query = request.query as { baseUrl: string };

    if (!query.baseUrl) {
      return reply.code(400).send({ error: 'baseUrl is required' });
    }

    try {
      const models = await llmProviderService.fetchOllamaModels(query.baseUrl);
      return reply.send(models);
    } catch (error) {
      return reply.code(400).send({ error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (error as Error).message });
    }
  });

  app.post('/api/llm-providers/test', async (request, reply) => {
    const body = request.body as { type: string; baseUrl?: string; apiKey?: string };

    if (!body.type) {
      return reply.code(400).send({ error: 'type is required' });
    }

    try {
      if (body.type === 'ollama') {
        if (!body.baseUrl) {
          return reply.code(400).send({ error: 'baseUrl is required for Ollama' });
        }
        const result = await llmProviderService.testOllamaConnection(body.baseUrl);
        return reply.send(result);
      } else {
        return reply.send({ success: true, message: '配置有效' });
      }
    } catch (error) {
      return reply.code(400).send({ error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (error as Error).message });
    }
  });
}
