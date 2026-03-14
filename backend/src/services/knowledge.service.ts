/**
 * 知识库服务
 * 管理知识库和文档的 CRUD
 */

import { prisma } from '../config/database.js';

export class KnowledgeService {
  // ========== 知识库 CRUD ==========

  async listBases() {
    return prisma.knowledgeBase.findMany({
      include: { documents: { select: { id: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getBaseById(id: string) {
    return prisma.knowledgeBase.findUnique({
      where: { id },
      include: { documents: true },
    });
  }

  async createBase(input: { name: string; description?: string; config?: Record<string, unknown> }) {
    return prisma.knowledgeBase.create({ data: input as any });
  }

  async updateBase(id: string, input: { name?: string; description?: string; config?: Record<string, unknown>; status?: string }) {
    return prisma.knowledgeBase.update({ where: { id }, data: input as any });
  }

  async deleteBase(id: string) {
    // Cascade 会自动删除关联的 documents
    return prisma.knowledgeBase.delete({ where: { id } });
  }

  // ========== 文档 CRUD ==========

  async listDocuments(knowledgeBaseId: string) {
    return prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getDocument(id: string) {
    return prisma.knowledgeDocument.findUnique({ where: { id } });
  }

  async createDocument(input: {
    knowledgeBaseId: string;
    filename: string;
    filepath: string;
    fileSize: number;
    mimeType?: string;
  }) {
    return prisma.knowledgeDocument.create({ data: input });
  }

  async updateDocumentStatus(id: string, status: string, extra?: { chunkCount?: number; error?: string }) {
    return prisma.knowledgeDocument.update({
      where: { id },
      data: {
        status,
        chunkCount: extra?.chunkCount,
        error: extra?.error || null,
      },
    });
  }

  async deleteDocument(id: string) {
    return prisma.knowledgeDocument.delete({ where: { id } });
  }
}

export const knowledgeService = new KnowledgeService();
