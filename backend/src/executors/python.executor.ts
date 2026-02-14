import { BaseExecutor } from './base.executor.js';
import type { ToolExecutionResult, ToolDefinition } from '../models/tool.types.js';
import path from 'path';
import fs from 'fs';

/**
 * Python 执行器
 */
export class PythonExecutor extends BaseExecutor {
  async execute(input: Record<string, unknown>): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const timeout = this.definition.execution.timeout || 30;

    try {
      const scriptPath = this.definition.execution.entrypoint;
      const inputJson = JSON.stringify(input);

      const { stdout, stderr } = await this.runCommand(
        'python3',
        [scriptPath],
        inputJson,
        timeout
      );

      if (stderr && !stdout) {
        return this.createErrorResult(stderr, Date.now() - startTime);
      }

      try {
        const output = JSON.parse(stdout);
        return this.createSuccessResult(output, Date.now() - startTime);
      } catch {
        return this.createSuccessResult({ result: stdout }, Date.now() - startTime);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return this.createErrorResult(message, Date.now() - startTime);
    }
  }
}
