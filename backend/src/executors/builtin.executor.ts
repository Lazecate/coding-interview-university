import { BaseExecutor } from './base.executor.js';
import type { ToolExecutionResult, ToolDefinition } from '../models/tool.types.js';
import { toolRegistry } from './tool.registry.js';

/**
 * 内置工具执行器
 */
export class BuiltinExecutor extends BaseExecutor {
  async execute(input: Record<string, unknown>): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const func = toolRegistry.getBuiltinFunction(this.definition.id);

    if (!func) {
      return this.createErrorResult(
        `Builtin function not found: ${this.definition.id}`,
        Date.now() - startTime
      );
    }

    try {
      const result = await func(input);
      return this.createSuccessResult(result, Date.now() - startTime);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return this.createErrorResult(message, Date.now() - startTime);
    }
  }
}
