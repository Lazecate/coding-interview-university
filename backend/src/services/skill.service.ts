import { prisma } from '../config/database.js';
import type {
  CreateSkillRequest,
  UpdateSkillRequest,
  SkillDefinition,
} from '../models/skill.types.js';

/**
 * Skill Service
 * 管理 Skill 的 CRUD 操作
 */
export class SkillService {
  /**
   * 创建 Skill
   */
  async create(data: CreateSkillRequest) {
    return prisma.skill.create({
      data: {
        id: data.id,
        name: data.name,
        version: data.version || '1.0.0',
        description: data.description || '',
        config: {
          tags: data.tags || [],
          inputSchema: data.inputSchema,
          outputSchema: data.outputSchema,
          workflows: data.workflows,
          defaultWorkflowId: data.defaultWorkflowId,
          requiredTools: data.requiredTools || [],
          requiredSkills: data.requiredSkills || [],
          returnDirect: data.returnDirect || false,
        } as any,
        status: 'active',
      },
    });
  }

  /**
   * 获取单个 Skill
   */
  async getById(id: string) {
    return prisma.skill.findUnique({
      where: { id },
    });
  }

  /**
   * 获取 Skill 列表
   */
  async list(options?: {
    status?: string;
    skip?: number;
    take?: number;
  }) {
    const where: any = {};
    if (options?.status) where.status = options.status;

    const [items, total] = await Promise.all([
      prisma.skill.findMany({
        where,
        skip: options?.skip,
        take: options?.take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.skill.count({ where }),
    ]);

    return { items, total };
  }

  /**
   * 更新 Skill
   */
  async update(id: string, data: UpdateSkillRequest) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Skill not found: ${id}`);
    }

    const existingConfig = existing.config as any;
    const updateData: any = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.version !== undefined) updateData.version = data.version;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.status !== undefined) updateData.status = data.status;

    const configUpdates: any = {};
    
    if (data.tags !== undefined) configUpdates.tags = data.tags;
    if (data.inputSchema !== undefined) configUpdates.inputSchema = data.inputSchema;
    if (data.outputSchema !== undefined) configUpdates.outputSchema = data.outputSchema;
    if (data.workflows !== undefined) configUpdates.workflows = data.workflows;
    if (data.defaultWorkflowId !== undefined) configUpdates.defaultWorkflowId = data.defaultWorkflowId;
    
    if (data.requiredTools !== undefined) {
      configUpdates.requiredTools = data.requiredTools;
    }
    if (data.requiredSkills !== undefined) {
      configUpdates.requiredSkills = data.requiredSkills;
    }
    if (data.returnDirect !== undefined) {
      configUpdates.returnDirect = data.returnDirect;
    }

    if (Object.keys(configUpdates).length > 0) {
      updateData.config = { ...existingConfig, ...configUpdates };
    }

    return prisma.skill.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * 删除 Skill
   */
  async delete(id: string) {
    return prisma.skill.delete({
      where: { id },
    });
  }

  /**
   * 启用 Skill
   */
  async enable(id: string) {
    return prisma.skill.update({
      where: { id },
      data: { status: 'active' },
    });
  }

  /**
   * 禁用 Skill
   */
  async disable(id: string) {
    return prisma.skill.update({
      where: { id },
      data: { status: 'disabled' },
    });
  }

  /**
   * 获取 Skill 定义
   */
  async getDefinition(id: string): Promise<SkillDefinition | null> {
    const skill = await this.getById(id);
    if (!skill) return null;

    const config = skill.config as any;
    return {
      id: skill.id,
      name: skill.name,
      version: skill.version,
      description: skill.description || '',
      tags: config.tags || [],
      inputSchema: config.inputSchema,
      outputSchema: config.outputSchema,
      workflows: config.workflows,
      defaultWorkflowId: config.defaultWorkflowId,
      requiredTools: config.requiredTools,
      requiredSkills: config.requiredSkills,
      returnDirect: config.returnDirect || false,
    };
  }

  /**
   * 检查 Skill 是否可用
   */
  async isAvailable(id: string): Promise<boolean> {
    const skill = await this.getById(id);
    return skill?.status === 'active';
  }
}

export const skillService = new SkillService();
