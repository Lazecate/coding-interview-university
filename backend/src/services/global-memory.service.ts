/**
 * 全局记忆服务
 * 管理组织规则、品牌资产等始终注入 Agent context 的内容
 */

import { prisma } from '../config/database.js';

export interface CreateGlobalMemoryInput {
  name: string;
  category: string;
  content: string;
  scope?: string;
  agentIds?: string[];
  priority?: number;
  enabled?: boolean;
}

export interface UpdateGlobalMemoryInput {
  name?: string;
  category?: string;
  content?: string;
  scope?: string;
  agentIds?: string[];
  priority?: number;
  enabled?: boolean;
}

export class GlobalMemoryService {
  async list() {
    return prisma.globalMemory.findMany({
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async getById(id: string) {
    return prisma.globalMemory.findUnique({ where: { id } });
  }

  /**
   * 获取指定 Agent 可见的所有全局记忆
   * scope=global 的所有 Agent 都可见
   * scope=group 的仅 agentIds 中包含该 Agent 的可见
   */
  async getForAgent(agentId: string) {
    const all = await prisma.globalMemory.findMany({
      where: { enabled: true },
      orderBy: { priority: 'asc' },
    });

    return all.filter((m) => {
      if (m.scope === 'global') return true;
      if (m.scope === 'group' && Array.isArray(m.agentIds)) {
        return (m.agentIds as string[]).includes(agentId);
      }
      return false;
    });
  }

  async create(input: CreateGlobalMemoryInput) {
    return prisma.globalMemory.create({
      data: {
        name: input.name,
        category: input.category,
        content: input.content,
        scope: input.scope || 'global',
        agentIds: input.agentIds || undefined,
        priority: input.priority ?? 0,
        enabled: input.enabled ?? true,
      },
    });
  }

  async update(id: string, input: UpdateGlobalMemoryInput) {
    return prisma.globalMemory.update({
      where: { id },
      data: {
        ...input,
        agentIds: input.agentIds !== undefined ? input.agentIds : undefined,
      },
    });
  }

  async delete(id: string) {
    return prisma.globalMemory.delete({ where: { id } });
  }

  async reorder(ids: string[]) {
    const updates = ids.map((id, index) =>
      prisma.globalMemory.update({
        where: { id },
        data: { priority: index },
      })
    );
    await prisma.$transaction(updates);
  }
}

export const globalMemoryService = new GlobalMemoryService();
