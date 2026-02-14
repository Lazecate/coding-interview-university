import type { ToolExecutionResult, ToolDefinition, ToolExecutionRequest } from '../models/tool.types.js';
import { toolRegistry } from './tool.registry.js';
import { toolService } from '../services/tool.service.js';
import { BuiltinExecutor } from './builtin.executor.js';
import { PythonExecutor } from './python.executor.js';
import { JavaScriptExecutor } from './javascript.executor.js';
import { prisma } from '../config/database.js';

/**
 * Tool 执行器
 * 统一执行入口
 */
export class ToolExecutor {
  /**
   * 执行 Tool
   */
  async execute(request: ToolExecutionRequest): Promise<ToolExecutionResult> {
    const { toolId, input, agentId, sessionId } = request;

    let definition = toolRegistry.getTool(toolId);
    let isBuiltin = false;

    if (definition && definition.execution.type === 'builtin') {
      isBuiltin = true;
    } else if (!definition) {
      definition = await toolRegistry.loadTool(toolId) || undefined;
    }

    if (!definition) {
      return {
        success: false,
        error: `Tool not found: ${toolId}`,
        duration: 0,
      };
    }

    if (!isBuiltin) {
      const isAvailable = await toolService.isAvailable(toolId);
      if (!isAvailable) {
        return {
          success: false,
          error: `Tool is not available: ${toolId}`,
          duration: 0,
        };
      }
    }

    const executor = this.getExecutor(definition);
    const result = await executor.execute(input);

    await this.recordExecution({
      toolId,
      agentId,
      sessionId,
      input,
      output: result.output,
      status: result.success ? 'completed' : 'failed',
      error: result.error,
      duration: result.duration,
    });

    return result;
  }

  /**
   * 获取对应的执行器
   */
  private getExecutor(definition: ToolDefinition) {
    const { type } = definition.execution;

    switch (type) {
      case 'builtin':
        return new BuiltinExecutor(definition);
      case 'plugin':
        if (definition.execution.runtime === 'python') {
          return new PythonExecutor(definition);
        }
        return new JavaScriptExecutor(definition);
      case 'remote':
        throw new Error('Remote execution not implemented yet');
      default:
        throw new Error(`Unknown execution type: ${type}`);
    }
  }

  /**
   * 记录执行结果
   */
  private async recordExecution(params: {
    toolId: string;
    agentId?: string;
    sessionId?: string;
    input: Record<string, unknown>;
    output?: Record<string, unknown>;
    status: string;
    error?: string;
    duration: number;
  }) {
    try {
      await prisma.execution.create({
        data: {
          agentId: params.agentId || 'system',
          sessionId: params.sessionId || null,
          toolId: params.toolId,
          type: 'tool',
          input: params.input as any,
          output: params.output as any,
          status: params.status,
          error: params.error,
          duration: params.duration,
        },
      });
    } catch {
      // 忽略记录错误，不影响主流程
    }
  }
}

export const toolExecutor = new ToolExecutor();
