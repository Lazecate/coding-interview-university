import { spawn } from 'child_process';
import type { ToolExecutionResult, ToolDefinition } from '../models/tool.types.js';

/**
 * 基础执行器抽象类
 */
export abstract class BaseExecutor {
  protected definition: ToolDefinition;

  constructor(definition: ToolDefinition) {
    this.definition = definition;
  }

  abstract execute(input: Record<string, unknown>): Promise<ToolExecutionResult>;

  /**
   * 创建成功结果
   */
  protected createSuccessResult(output: Record<string, unknown>, duration: number): ToolExecutionResult {
    return {
      success: true,
      output,
      duration,
    };
  }

  /**
   * 创建错误结果
   */
  protected createErrorResult(error: string, duration: number): ToolExecutionResult {
    return {
      success: false,
      error,
      duration,
    };
  }

  /**
   * 执行命令
   */
  protected async runCommand(
    command: string,
    args: string[],
    input: string,
    timeout: number
  ): Promise<{ stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
      const proc = spawn(command, args, {
        timeout: timeout * 1000,
        env: {
          ...process.env,
          PATH: process.env.PATH,
        },
        cwd: '/tmp',
      });

      let stdout = '';
      let stderr = '';
      const MAX_OUTPUT = 10 * 1024 * 1024; // 10MB max output

      proc.stdout.on('data', (data) => {
        if (stdout.length < MAX_OUTPUT) {
          stdout += data.toString();
        }
      });

      proc.stderr.on('data', (data) => {
        if (stderr.length < MAX_OUTPUT) {
          stderr += data.toString();
        }
      });

      proc.on('error', (err) => {
        reject(err);
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve({ stdout, stderr });
        } else {
          reject(new Error(stderr || `Process exited with code ${code}`));
        }
      });

      proc.stdin.write(input);
      proc.stdin.end();

      setTimeout(() => {
        proc.kill();
        reject(new Error('Execution timeout'));
      }, timeout * 1000);
    });
  }
}
