import { prisma } from '../config/database.js';
import type { CreateMessageRequest } from '../models/agent.types.js';

/**
 * Message Service
 * 管理消息的存储和查询
 */
export class MessageService {
  /**
   * 添加消息
   */
  async create(data: CreateMessageRequest) {
    return prisma.message.create({
      data: {
        sessionId: data.sessionId,
        role: data.role,
        content: data.content,
        metadata: data.metadata as any,
      },
    });
  }

  /**
   * 获取单条消息
   */
  async getById(id: string) {
    return prisma.message.findUnique({
      where: { id },
    });
  }

  /**
   * 获取会话的消息列表
   */
  async listBySession(sessionId: string, options?: { skip?: number; take?: number }) {
    const [items, total] = await Promise.all([
      prisma.message.findMany({
        where: { sessionId },
        skip: options?.skip,
        take: options?.take,
        orderBy: { createdAt: 'asc' },
      }),
      prisma.message.count({ where: { sessionId } }),
    ]);

    return { items, total };
  }

  /**
   * 获取会话最近的消息（用于上下文）
   */
  async getRecentMessages(sessionId: string, limit: number = 20) {
    return prisma.message.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }).then(messages => messages.reverse());
  }

  /**
   * 获取对话最近的消息（跨 Session，用于上下文）
   */
  async getRecentMessagesByConversation(conversationId: string, limit: number = 20) {
    const sessions = await prisma.session.findMany({
      where: { conversationId },
      select: { id: true },
    });
    
    const sessionIds = sessions.map(s => s.id);
    
    if (sessionIds.length === 0) {
      return [];
    }
    
    return prisma.message.findMany({
      where: {
        sessionId: { in: sessionIds },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }).then(messages => messages.reverse());
  }

  /**
   * 批量创建消息
   */
  async createMany(messages: CreateMessageRequest[]) {
    return prisma.message.createMany({
      data: messages.map(m => ({
        sessionId: m.sessionId,
        role: m.role,
        content: m.content,
        metadata: m.metadata as any,
      })),
    });
  }
}

export const messageService = new MessageService();
