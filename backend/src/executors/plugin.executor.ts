import { BaseExecutor } from './base.executor.js';
import type { ToolExecutionResult, ToolDefinition } from '../models/tool.types.js';
import { toolRegistry } from './tool.registry.js';
import { readFile } from 'fs/promises';
import path from 'path';

/**
 * Plugin 执行器
 * 执行动态生成的 JavaScript 代码
 */
export class PluginExecutor extends BaseExecutor {
  async execute(input: Record<string, unknown>): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const func = toolRegistry.getPluginFunction(this.definition.id);

    if (!func) {
      return this.createErrorResult(
        `Plugin function not found: ${this.definition.id}`,
        Date.now() - startTime
      );
    }

    try {
      const processedInput = await this.processFileInput(input);
      const result = await func(processedInput);
      return this.createSuccessResult(result, Date.now() - startTime);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return this.createErrorResult(message, Date.now() - startTime);
    }
  }

  /**
   * 处理文件输入
   * 如果工具配置了 fileInput，读取文件内容并替换路径参数
   */
  private async processFileInput(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const fileInput = this.definition.fileInput;
    
    console.log(`[PluginExecutor] processFileInput for ${this.definition.id}:`, {
      hasFileInput: !!fileInput,
      enabled: fileInput?.enabled,
      inputFilePath: input.filePath
    });
    
    if (!fileInput?.enabled) {
      console.log(`[PluginExecutor] fileInput not enabled, skipping file read`);
      return input;
    }

    const filePath = input.filePath as string;
    if (!filePath) {
      console.log(`[PluginExecutor] no filePath in input`);
      return input;
    }

    try {
      const fileContent = await readFile(filePath, 'utf-8');
      const processedInput = { ...input };
      
      if (fileInput.outputField) {
        processedInput[fileInput.outputField] = fileContent;
      } else {
        processedInput.filePath = fileContent;
      }
      
      console.log(`[PluginExecutor] Read file content for ${this.definition.id}: ${filePath}, size: ${fileContent.length}`);
      
      return processedInput;
    } catch (error) {
      console.error(`[PluginExecutor] Failed to read file: ${filePath}`, error);
      throw new Error(`无法读取文件: ${filePath}`);
    }
  }
}
