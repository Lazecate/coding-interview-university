import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/database.js';
import { 
  feishuMessageBridge, 
  startFeishuWSClient, 
  stopFeishuWSClient,
  restartFeishuWSClient,
} from '../../connectors/feishu/index.js';

/**
 * 注册飞书路由
 * 使用长连接模式接收消息
 */
export async function feishuRoutes(app: FastifyInstance) {
  
  /**
   * 启用/禁用飞书机器人
   * POST /api/feishu/:agentId/toggle
   */
  app.post('/api/feishu/:agentId/toggle', async (request, reply) => {
    const params = request.params as { agentId: string };
    const body = request.body as { enabled: boolean };
    
    const agent = await prisma.agent.findUnique({
      where: { id: params.agentId },
    });
    
    if (!agent) {
      return reply.code(404).send({ error: 'Agent not found' });
    }
    
    if (body.enabled) {
      if (!agent.feishuAppId || !agent.feishuAppSecret) {
        return reply.code(400).send({ error: '请先配置飞书 App ID 和 App Secret' });
      }
      
      try {
        await startFeishuWSClient(params.agentId, {
          appId: agent.feishuAppId,
          appSecret: agent.feishuAppSecret,
        });
        
        await prisma.agent.update({
          where: { id: params.agentId },
          data: { feishuBotEnabled: true },
        });
        
        return reply.send({
          success: true,
          message: '飞书机器人已启用',
          feishuBotEnabled: true,
        });
      } catch (error) {
        console.error('[FeishuRoutes] Failed to start WS client:', error);
        return reply.code(500).send({ error: '启动飞书机器人失败' });
      }
    } else {
      await stopFeishuWSClient(params.agentId);
      
      await prisma.agent.update({
        where: { id: params.agentId },
        data: { feishuBotEnabled: false },
      });
      
      return reply.send({
        success: true,
        message: '飞书机器人已禁用',
        feishuBotEnabled: false,
      });
    }
  });

  /**
   * 获取飞书 Bot 状态
   * GET /api/feishu/:agentId/status
   */
  app.get('/api/feishu/:agentId/status', async (request, reply) => {
    const params = request.params as { agentId: string };
    
    const agent = await prisma.agent.findUnique({
      where: { id: params.agentId },
      select: {
        feishuAppId: true,
        feishuBotEnabled: true,
      },
    });
    
    if (!agent) {
      return reply.code(404).send({ error: 'Agent not found' });
    }
    
    return reply.send({
      configured: !!agent.feishuAppId,
      enabled: agent.feishuBotEnabled,
      feishuAppId: agent.feishuAppId,
    });
  });

  /**
   * 测试发送消息
   * POST /api/feishu/:agentId/test
   */
  app.post('/api/feishu/:agentId/test', async (request, reply) => {
    const params = request.params as { agentId: string };
    const body = request.body as { openId: string; message: string };
    
    const agent = await prisma.agent.findUnique({
      where: { id: params.agentId },
    });
    
    if (!agent || !agent.feishuAppId || !agent.feishuAppSecret) {
      return reply.code(400).send({ error: '请先配置飞书应用' });
    }
    
    try {
      const result = await feishuMessageBridge.sendTextMessage(
        params.agentId,
        {
          appId: agent.feishuAppId,
          appSecret: agent.feishuAppSecret,
        },
        body.openId,
        'open_id',
        body.message
      );
      
      return reply.send({
        success: result.success,
        messageId: result.messageId,
        error: result.error,
      });
    } catch (error) {
      console.error('[FeishuRoutes] Test message error:', error);
      return reply.code(500).send({ error: '发送消息失败' });
    }
  });
}
