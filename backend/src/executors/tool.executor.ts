import type { ToolExecutionResult, ToolDefinition, ToolExecutionRequest } from '../models/tool.types.js';
import { toolRegistry } from './tool.registry.js';
import { toolService } from '../services/tool.service.js';
import { BuiltinExecutor } from './builtin.executor.js';
import { PluginExecutor } from './plugin.executor.js';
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

    console.log('[ToolExecutor] Execute request:', { toolId, input, agentId, sessionId });

    let definition = toolRegistry.getTool(toolId);
    let isBuiltin = false;

    console.log('[ToolExecutor] Definition from registry:', definition ? {
      id: definition.id,
      name: definition.name,
      executionType: definition.execution.type,
    } : null);

    if (definition && definition.execution.type === 'builtin') {
      isBuiltin = true;
      console.log('[ToolExecutor] Tool is builtin');
    } else if (!definition) {
      definition = await toolRegistry.loadTool(toolId) || undefined;
      console.log('[ToolExecutor] Loaded definition from service:', definition ? {
        id: definition.id,
        name: definition.name,
        executionType: definition.execution.type,
      } : null);
    }

    if (!definition) {
      console.error('[ToolExecutor] Tool not found:', toolId);
      return {
        success: false,
        error: `Tool not found: ${toolId}`,
        duration: 0,
      };
    }

    if (!isBuiltin) {
      const isAvailable = await toolService.isAvailable(toolId);
      console.log('[ToolExecutor] Tool availability:', isAvailable);
      if (!isAvailable) {
        return {
          success: false,
          error: `Tool is not available: ${toolId}`,
          duration: 0,
        };
      }
    }

    const executor = this.getExecutor(definition);
    console.log('[ToolExecutor] Using executor:', executor.constructor.name);
    
    const result = await executor.execute(input);
    console.log('[ToolExecutor] Execution result:', result);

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
        return new PluginExecutor(definition);
      case 'python':
        return new PythonExecutor(definition);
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
      // 只有当 agentId 存在且有效时才创建执行记录
      if (!params.agentId) {
        console.log('[ToolExecutor] Skipping execution record: no agentId provided');
        return;
      }

      // 检查是否为内置工具（内置工具没有数据库记录）
      const builtinToolIds = ['web_scraper', 'document_parser', 'file_info', 'pdf_parser', 'http_request', 'code_runner', 'chart_generator'];
      if (builtinToolIds.includes(params.toolId)) {
        console.log(`[ToolExecutor] Skipping execution record for builtin tool: ${params.toolId}`);
        return;
      }

      // 验证 agentId 是否存在
      const agentExists = await prisma.agent.findUnique({
        where: { id: params.agentId },
        select: { id: true },
      });

      if (!agentExists) {
        console.log(`[ToolExecutor] Skipping execution record: agent ${params.agentId} does not exist`);
        return;
      }

      // 验证 toolId 是否存在
      const toolExists = await prisma.tool.findUnique({
        where: { id: params.toolId },
        select: { id: true },
      });

      if (!toolExists) {
        console.log(`[ToolExecutor] Skipping execution record: tool ${params.toolId} does not exist in database`);
        return;
      }

      await prisma.execution.create({
        data: {
          agentId: params.agentId,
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
    } catch (error) {
      // 忽略记录错误，不影响主流程
      console.error('[ToolExecutor] Failed to record execution:', error);
    }
  }
}

export const toolExecutor = new ToolExecutor();
