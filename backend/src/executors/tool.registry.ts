import type { ToolDefinition, BuiltinToolFunction } from '../models/tool.types.js';
import { toolService } from '../services/tool.service.js';

/**
 * Tool Registry
 * 管理 Tool 的注册和发现
 */
export class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();
  private builtinFunctions: Map<string, BuiltinToolFunction> = new Map();

  /**
   * 注册 Tool
   */
  register(definition: ToolDefinition): void {
    this.tools.set(definition.id, definition);
  }

  /**
   * 注册内置工具函数
   */
  registerBuiltin(id: string, func: BuiltinToolFunction): void {
    this.builtinFunctions.set(id, func);
  }

  /**
   * 获取 Tool 定义
   */
  getTool(id: string): ToolDefinition | undefined {
    return this.tools.get(id);
  }

  /**
   * 获取内置工具函数
   */
  getBuiltinFunction(id: string): BuiltinToolFunction | undefined {
    return this.builtinFunctions.get(id);
  }

  /**
   * 检查 Tool 是否已注册
   */
  hasTool(id: string): boolean {
    return this.tools.has(id);
  }

  /**
   * 检查内置工具函数是否存在
   */
  hasBuiltinFunction(id: string): boolean {
    return this.builtinFunctions.has(id);
  }

  /**
   * 从数据库加载 Tool
   */
  async loadTool(id: string): Promise<ToolDefinition | null> {
    if (this.tools.has(id)) {
      return this.tools.get(id)!;
    }

    const definition = await toolService.getDefinition(id);
    if (definition && definition.execution.type === 'builtin') {
      this.tools.set(id, definition);
    }
    return definition;
  }

  /**
   * 加载所有活跃的 Tool
   */
  async loadAllActive(): Promise<void> {
    const { items } = await toolService.list({ status: 'active' });
    for (const tool of items) {
      const config = tool.config as any;
      const definition: ToolDefinition = {
        id: tool.id,
        name: tool.name,
        version: tool.version,
        description: tool.description || '',
        category: tool.category as any,
        tags: config.tags || [],
        inputSchema: config.inputSchema,
        outputSchema: config.outputSchema,
        execution: config.execution,
        permissions: config.permissions,
      };
      this.tools.set(tool.id, definition);
    }
  }

  /**
   * 获取所有已注册的 Tool ID
   */
  getAllToolIds(): string[] {
    return Array.from(this.tools.keys());
  }

  /**
   * 清除所有注册
   */
  clear(): void {
    this.tools.clear();
    this.builtinFunctions.clear();
  }
}

export const toolRegistry = new ToolRegistry();
