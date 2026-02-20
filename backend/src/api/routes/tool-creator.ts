/**
 * Tool Creator API Routes
 * 工具创建代理 API 路由
 */
import { FastifyInstance } from 'fastify';
import { toolCreatorService } from '../../services/tool-creator.service.js';

export async function toolCreatorRoutes(fastify: FastifyInstance) {
  fastify.post('/api/tool-creator/sessions', async (request, reply) => {
    const session = toolCreatorService.createSession();
    return {
      success: true,
      session: {
        id: session.id,
        status: session.status,
        createdAt: session.createdAt,
      },
      message: '您好！我是工具创建助手。请描述您想要创建的工具的功能，我会引导您完成创建过程。',
    };
  });

  fastify.get('/api/tool-creator/sessions/:sessionId', async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const session = toolCreatorService.getSession(sessionId);
    
    if (!session) {
      return reply.status(404).send({
        success: false,
        error: 'Session not found',
      });
    }

    return {
      success: true,
      session: {
        id: session.id,
        status: session.status,
        collectedProps: session.collectedProps,
        messages: session.messages.slice(-10),
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      },
    };
  });

  fastify.post('/api/tool-creator/sessions/:sessionId/messages', async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const { message, stream = false } = request.body as { message: string; stream?: boolean };

    if (!message) {
      return reply.status(400).send({
        success: false,
        error: 'Message is required',
      });
    }

    try {
      if (stream) {
        reply.raw.setHeader('Content-Type', 'text/event-stream');
        reply.raw.setHeader('Cache-Control', 'no-cache');
        reply.raw.setHeader('Connection', 'keep-alive');

        const result = await toolCreatorService.processMessage(sessionId, message);
        
        const fullMessage = result.message;
        const words = fullMessage.split('');
        
        for (let i = 0; i < words.length; i++) {
          const chunk = JSON.stringify({ delta: words[i] });
          reply.raw.write(`data: ${chunk}\n\n`);
          
          await new Promise(resolve => setTimeout(resolve, 20));
        }

        const finalData = JSON.stringify({
          message: fullMessage,
          isComplete: result.isComplete,
          duplicateCheck: result.duplicateCheck,
          isFinal: true,
        });
        reply.raw.write(`data: ${finalData}\n\n`);
        reply.raw.end();
        return;
      }

      const result = await toolCreatorService.processMessage(sessionId, message);
      return {
        success: true,
        ...result,
      };
    } catch (error) {
      if (stream) {
        const errorData = JSON.stringify({ error: error instanceof Error ? error.message : 'Failed to process message' });
        reply.raw.write(`data: ${errorData}\n\n`);
        reply.raw.end();
        return;
      }
      return reply.status(500).send({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to process message',
      });
    }
  });

  fastify.post('/api/tool-creator/sessions/:sessionId/create', async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const { confirm } = request.body as { confirm?: boolean };

    console.log(`[ToolCreator API] Create request for session: ${sessionId}, confirm: ${confirm}`);

    if (!confirm) {
      return reply.status(400).send({
        success: false,
        error: 'Please confirm the creation',
      });
    }

    try {
      const result = await toolCreatorService.createTool(sessionId);
      
      console.log(`[ToolCreator API] Create result:`, {
        success: result.success,
        toolId: result.toolId,
        error: result.error,
        savedConfig: result.savedConfig,
      });
      
      return result;
    } catch (error) {
      console.error(`[ToolCreator API] Create error:`, error);
      return reply.status(500).send({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create tool',
      });
    }
  });

  fastify.post('/api/tool-creator/check-duplicate', async (request, reply) => {
    const props = request.body as Record<string, unknown>;
    
    const result = await toolCreatorService.checkDuplicate(props);
    return {
      success: true,
      ...result,
    };
  });

  fastify.post('/api/tool-creator/generate-code', async (request, reply) => {
    const props = request.body as Record<string, unknown>;
    
    try {
      const result = await toolCreatorService.generateCode(props as any);
      return result;
    } catch (error) {
      return reply.status(500).send({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate code',
      });
    }
  });
}
