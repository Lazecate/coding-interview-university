import { prisma } from '../config/database.js';
import { toolRegistry } from '../executors/tool.registry.js';
import type {
  ToolCategory,
  CreateToolRequest,
  UpdateToolRequest,
  ToolDefinition,
  ToolPermissions,
} from '../models/tool.types.js';

/**
 * 默认权限配置
 */
const DEFAULT_PERMISSIONS: ToolPermissions = {
  network: false,
  filesystem: [],
  envVars: [],
};

/**
 * Tool Service
 * 管理 Tool 的 CRUD 操作
 */
export class ToolService {
  /**
   * 创建 Tool
   */
  async create(data: CreateToolRequest) {
    const permissions: ToolPermissions = {
      ...DEFAULT_PERMISSIONS,
      ...data.permissions,
    };

    return prisma.tool.create({
      data: {
        id: data.id,
        name: data.name,
        version: data.version || '1.0.0',
        description: data.description || '',
        category: data.category,
        config: {
          tags: data.tags || [],
          inputSchema: data.inputSchema,
          outputSchema: data.outputSchema,
          execution: data.execution,
          permissions,
          fileInput: data.fileInput || { enabled: false },
        } as any,
        status: 'active',
      },
    });
  }

  /**
   * 获取单个 Tool（包含内置工具）
   */
  async getById(id: string) {
    const builtinTool = toolRegistry.getTool(id);
    if (builtinTool) {
      return {
        id: builtinTool.id,
        name: builtinTool.name,
        version: builtinTool.version,
        description: builtinTool.description,
        category: builtinTool.category,
        config: {
          tags: builtinTool.tags,
          inputSchema: builtinTool.inputSchema,
          outputSchema: builtinTool.outputSchema,
          execution: builtinTool.execution,
          permissions: builtinTool.permissions,
        },
        status: 'active',
        isBuiltin: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }
    
    return prisma.tool.findUnique({
      where: { id },
    });
  }

  /**
   * 获取 Tool 列表（包含内置工具）
   */
  async list(options?: {
    category?: ToolCategory;
    status?: string;
    skip?: number;
    take?: number;
  }) {
    const where: any = {};
    if (options?.category) where.category = options.category;
    if (options?.status) where.status = options.status;

    const [dbItems, total] = await Promise.all([
      prisma.tool.findMany({
        where,
        skip: options?.skip,
        take: options?.take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.tool.count({ where }),
    ]);

    const builtinToolIds = toolRegistry.getAllToolIds();
    const builtinItems = builtinToolIds.map(id => {
      const def = toolRegistry.getTool(id);
      if (!def) return null;
      if (def.execution.type !== 'builtin') return null;
      return {
        id: def.id,
        name: def.name,
        version: def.version,
        description: def.description,
        category: def.category,
        config: {
          tags: def.tags,
          inputSchema: def.inputSchema,
          outputSchema: def.outputSchema,
          execution: def.execution,
          permissions: def.permissions,
        },
        status: 'active',
        isBuiltin: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }).filter(Boolean);

    return { 
      items: [...builtinItems, ...dbItems] as any[], 
      total: total + builtinItems.length 
    };
  }

  /**
   * 更新 Tool
   */
  async update(id: string, data: UpdateToolRequest) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Tool not found: ${id}`);
    }

    const existingConfig = existing.config as any;
    const updateData: any = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.version !== undefined) updateData.version = data.version;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.category !== undefined) updateData.category = data.category;
    if (data.status !== undefined) updateData.status = data.status;

    if (data.tags !== undefined || data.inputSchema !== undefined ||
        data.outputSchema !== undefined || data.execution !== undefined ||
        data.permissions !== undefined || data.fileInput !== undefined) {
      updateData.config = {
        ...existingConfig,
        ...(data.tags !== undefined && { tags: data.tags }),
        ...(data.inputSchema !== undefined && { inputSchema: data.inputSchema }),
        ...(data.outputSchema !== undefined && { outputSchema: data.outputSchema }),
        ...(data.execution !== undefined && {
          execution: { ...existingConfig.execution, ...data.execution },
        }),
        ...(data.permissions !== undefined && {
          permissions: { ...existingConfig.permissions, ...data.permissions },
        }),
        ...(data.fileInput !== undefined && { fileInput: data.fileInput }),
      };
    }

    return prisma.tool.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * 删除 Tool
   */
  async delete(id: string) {
    return prisma.tool.delete({
      where: { id },
    });
  }

  /**
   * 更新 Tool 代码
   */
  async updateCode(id: string, code: string) {
    const tool = await prisma.tool.findUnique({
      where: { id },
    });

    if (!tool) {
      throw new Error('Tool not found');
    }

    return prisma.tool.update({
      where: { id },
      data: {
        code: code,
      },
    });
  }

  /**
   * 启用 Tool
   */
  async enable(id: string) {
    return prisma.tool.update({
      where: { id },
      data: { status: 'active' },
    });
  }

  /**
   * 禁用 Tool
   */
  async disable(id: string) {
    return prisma.tool.update({
      where: { id },
      data: { status: 'disabled' },
    });
  }

  /**
   * 获取 Tool 定义
   */
  async getDefinition(id: string): Promise<ToolDefinition | null> {
    const tool = await this.getById(id);
    if (!tool) return null;

    const config = tool.config as any;
    return {
      id: tool.id,
      name: tool.name,
      version: tool.version,
      description: tool.description || '',
      category: tool.category as ToolCategory,
      tags: config.tags || [],
      inputSchema: config.inputSchema,
      outputSchema: config.outputSchema,
      execution: config.execution,
      permissions: config.permissions,
    };
  }

  /**
   * 检查 Tool 是否可用
   */
  async isAvailable(id: string): Promise<boolean> {
    const tool = await this.getById(id);
    return tool?.status === 'active';
  }
}

export const toolService = new ToolService();
