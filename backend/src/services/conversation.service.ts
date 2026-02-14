/**
 * Conversation 服务
 * 管理对话的 CRUD 操作
 */
import { prisma } from '../config/database.js';
import type { Conversation, Prisma } from '@prisma/client';

export interface CreateConversationInput {
  agentId: string;
  title?: string;
}

export interface UpdateConversationInput {
  title?: string;
  status?: string;
}

export const conversationService = {
  async list(agentId?: string): Promise<Conversation[]> {
    const where: Prisma.ConversationWhereInput = agentId ? { agentId } : {};
    return prisma.conversation.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        sessions: {
          select: { id: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
  },

  async getById(id: string): Promise<Conversation | null> {
    return prisma.conversation.findUnique({
      where: { id },
      include: {
        sessions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  },

  async create(input: CreateConversationInput): Promise<Conversation> {
    return prisma.conversation.create({
      data: {
        agentId: input.agentId,
        title: input.title,
      },
    });
  },

  async update(id: string, input: UpdateConversationInput): Promise<Conversation> {
    return prisma.conversation.update({
      where: { id },
      data: {
        title: input.title,
        status: input.status,
      },
    });
  },

  async delete(id: string): Promise<Conversation> {
    return prisma.$transaction(async (tx) => {
      const sessions = await tx.session.findMany({
        where: { conversationId: id },
        select: { id: true },
      });

      const sessionIds = sessions.map(s => s.id);

      if (sessionIds.length > 0) {
        await tx.message.deleteMany({
          where: { sessionId: { in: sessionIds } },
        });

        await tx.execution.deleteMany({
          where: { sessionId: { in: sessionIds } },
        });

        await tx.session.deleteMany({
          where: { id: { in: sessionIds } },
        });
      }

      return tx.conversation.delete({
        where: { id },
      });
    });
  },

  async generateTitle(conversationId: string): Promise<string> {
    const messages = await prisma.message.findMany({
      where: {
        session: { conversationId },
        role: 'user',
      },
      orderBy: { createdAt: 'asc' },
      take: 1,
    });

    if (messages.length > 0) {
      const content = messages[0].content;
      const title = content.length > 50 ? content.substring(0, 50) + '...' : content;
      await this.update(conversationId, { title });
      return title;
    }

    return '新对话';
  },
};

export default conversationService;
