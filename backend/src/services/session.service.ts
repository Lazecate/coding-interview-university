import { prisma } from '../config/database.js';
import type { SessionStatus, CreateSessionRequest } from '../models/agent.types.js';
import { conversationService } from './conversation.service.js';

/**
 * Session Service
 * 管理会话的创建、查询和状态
 */
export class SessionService {
  /**
   * 创建会话
   */
  async create(data: CreateSessionRequest & { conversationId?: string }) {
    let conversationId = data.conversationId;
    
    if (!conversationId) {
      const conversation = await conversationService.create({
        agentId: data.agentId,
      });
      conversationId = conversation.id;
    }

    return prisma.session.create({
      data: {
        agentId: data.agentId,
        conversationId,
        context: data.context as any,
        status: 'active',
      },
    });
  }

  /**
   * 获取单个会话
   */
  async getById(id: string) {
    return prisma.session.findUnique({
      where: { id },
      include: {
        agent: true,
        conversation: true,
      },
    });
  }

  /**
   * 获取 Agent 的会话列表
   */
  async listByAgent(agentId: string, options?: { skip?: number; take?: number }) {
    const [items, total] = await Promise.all([
      prisma.session.findMany({
        where: { agentId },
        skip: options?.skip,
        take: options?.take,
        orderBy: { createdAt: 'desc' },
        include: {
          conversation: true,
        },
      }),
      prisma.session.count({ where: { agentId } }),
    ]);

    return { items, total };
  }

  /**
   * 获取所有会话列表
   */
  async list(options?: { skip?: number; take?: number; agentId?: string }) {
    return prisma.session.findMany({
      where: options?.agentId ? { agentId: options.agentId } : undefined,
      skip: options?.skip,
      take: options?.take,
      orderBy: { createdAt: 'desc' },
      include: {
        agent: {
          select: { id: true, name: true },
        },
        conversation: true,
      },
    });
  }

  /**
   * 删除会话
   */
  async delete(id: string) {
    return prisma.session.delete({
      where: { id },
    });
  }

  /**
   * 更新会话上下文
   */
  async updateContext(id: string, context: Record<string, unknown>) {
    const session = await this.getById(id);
    if (!session) throw new Error('Session not found');

    const mergedContext = {
      ...(session.context as object),
      ...context,
    };

    return prisma.session.update({
      where: { id },
      data: { context: mergedContext as any },
    });
  }

  /**
   * 结束会话
   */
  async end(id: string) {
    return prisma.session.update({
      where: { id },
      data: { status: 'ended' as SessionStatus },
    });
  }

  /**
   * 检查会话是否活跃
   */
  async isActive(id: string): Promise<boolean> {
    const session = await this.getById(id);
    return session?.status === 'active';
  }
}

export const sessionService = new SessionService();
