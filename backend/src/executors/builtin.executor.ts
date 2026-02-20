import { BaseExecutor } from './base.executor.js';
import type { ToolExecutionResult, ToolDefinition } from '../models/tool.types.js';
import { toolRegistry } from './tool.registry.js';

/**
 * 内置工具执行器
 */
export class BuiltinExecutor extends BaseExecutor {
  async execute(input: Record<string, unknown>): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const toolId = this.definition.id;
    
    console.log(`[BuiltinExecutor] Executing builtin tool: ${toolId}`);
    console.log(`[BuiltinExecutor] Input:`, input);
    
    const func = toolRegistry.getBuiltinFunction(toolId);
    console.log(`[BuiltinExecutor] Function found:`, !!func);

    if (!func) {
      console.error(`[BuiltinExecutor] Builtin function not found: ${toolId}`);
      console.log(`[BuiltinExecutor] Available builtin functions:`, toolRegistry.getAllBuiltinIds());
      return this.createErrorResult(
        `Builtin function not found: ${toolId}`,
        Date.now() - startTime
      );
    }

    try {
      console.log(`[BuiltinExecutor] Calling function...`);
      const result = await func(input);
      console.log(`[BuiltinExecutor] Function result:`, result);
      return this.createSuccessResult(result, Date.now() - startTime);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[BuiltinExecutor] Execution error:`, error);
      return this.createErrorResult(message, Date.now() - startTime);
    }
  }
}
