import { BaseExecutor } from './base.executor.js';
import type { ToolExecutionResult, ToolDefinition } from '../models/tool.types.js';
import { toolService } from '../services/tool.service.js';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';

/**
 * Python 执行器
 * 支持执行动态生成的 Python 代码
 */
export class PythonExecutor extends BaseExecutor {
  async execute(input: Record<string, unknown>): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const timeout = this.definition.execution.timeout || 60;

    try {
      // 获取工具代码
      const tool = await toolService.getById(this.definition.id);
      
      console.log(`[PythonExecutor] Tool ID: ${this.definition.id}`);
      console.log(`[PythonExecutor] Tool object:`, tool ? `exists, keys: ${Object.keys(tool).join(', ')}` : 'null');
      console.log(`[PythonExecutor] Has code field:`, tool && 'code' in tool);
      console.log(`[PythonExecutor] Code length:`, tool && 'code' in tool && tool.code ? (tool.code as string).length : 0);
      
      // 检查是否是数据库工具（有 code 字段）
      const pythonCode = tool && 'code' in tool ? tool.code : null;

      if (!pythonCode) {
        return this.createErrorResult(
          `Python tool ${this.definition.id} has no code defined`,
          Date.now() - startTime
        );
      }

      // 包装代码，使其能够接收输入并输出 JSON
      const wrappedCode = this.wrapPythonCode(pythonCode, input);

      // 创建临时文件
      const tempDir = os.tmpdir();
      const tempFile = path.join(tempDir, `tool_${uuidv4()}.py`);

      try {
        // 写入临时文件
        await fs.promises.writeFile(tempFile, wrappedCode, 'utf-8');

        console.log(`[PythonExecutor] Executing Python script: ${tempFile}`);
        console.log(`[PythonExecutor] Input:`, JSON.stringify(input, null, 2));

        const { stdout, stderr } = await this.runCommand(
          'python3',
          [tempFile],
          '',
          timeout
        );

        console.log(`[PythonExecutor] stdout length: ${stdout.length}`);
        if (stderr) {
          console.log(`[PythonExecutor] stderr: ${stderr}`);
        }

        // 清理临时文件
        try {
          await fs.promises.unlink(tempFile);
        } catch {
          // 忽略清理错误
        }

        if (stderr && !stdout) {
          return this.createErrorResult(stderr, Date.now() - startTime);
        }

        // 尝试解析 JSON 输出
        try {
          // 查找 JSON 输出（在 ===JSON_OUTPUT=== 标记之后）
          const jsonMatch = stdout.match(/===JSON_OUTPUT===\s*([\s\S]*?)\s*===END_JSON_OUTPUT===/);
          if (jsonMatch) {
            const output = JSON.parse(jsonMatch[1]);
            return this.createSuccessResult(output, Date.now() - startTime);
          }

          // 尝试直接解析整个输出
          const output = JSON.parse(stdout.trim());
          return this.createSuccessResult(output, Date.now() - startTime);
        } catch {
          // 返回原始输出
          return this.createSuccessResult({ result: stdout.trim() }, Date.now() - startTime);
        }
      } catch (execError) {
        // 清理临时文件
        try {
          await fs.promises.unlink(tempFile);
        } catch {
          // 忽略清理错误
        }
        throw execError;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return this.createErrorResult(message, Date.now() - startTime);
    }
  }

  /**
   * 包装 Python 代码，使其能够接收输入并输出 JSON
   * @param code - 原始 Python 代码
   * @param input - 输入参数
   * @returns 包装后的 Python 代码
   */
  private wrapPythonCode(code: string, input: Record<string, unknown>): string {
    // 检查代码是否已经包含 main 函数或执行逻辑
    const hasMainFunction = code.includes('def main(') || code.includes('def execute(');
    const hasMainCall = code.includes("if __name__ ==");

    // 将输入转换为 Python 字典格式
    const inputJson = JSON.stringify(input);

    // 生成包装代码
    let wrappedCode = `# -*- coding: utf-8 -*-
import json
import sys
import base64
import io
import platform

# 配置中文字体支持（用于 matplotlib 图表）
def _setup_chinese_font():
    \"\"\"配置 matplotlib 支持中文\"\"\"
    try:
        import matplotlib
        import matplotlib.pyplot as plt
        system = platform.system()
        if system == 'Darwin':  # macOS
            plt.rcParams['font.sans-serif'] = ['Arial Unicode MS', 'PingFang SC', 'Heiti TC', 'STHeiti', 'SimHei']
        elif system == 'Windows':
            plt.rcParams['font.sans-serif'] = ['Microsoft YaHei', 'SimHei', 'SimSun', 'KaiTi']
        else:  # Linux
            plt.rcParams['font.sans-serif'] = ['WenQuanYi Micro Hei', 'Noto Sans CJK SC', 'SimHei', 'DejaVu Sans']
        plt.rcParams['axes.unicode_minus'] = False  # 解决负号显示问题
    except Exception:
        pass  # 如果 matplotlib 未安装，忽略错误

_setup_chinese_font()

# 辅助函数：解码 base64 文件数据
def decode_base64_file(base64_data):
    """
    解码 base64 文件数据
    @param base64_data - base64 编码的字符串（可以是 data URL 格式）
    @returns 解码后的字节数据
    """
    try:
        if not base64_data:
            return None
        # 如果是 data URL 格式，提取 base64 部分
        if isinstance(base64_data, str) and base64_data.startswith('data:'):
            base64_data = base64_data.split(',', 1)[1]
        # 解码 base64
        file_bytes = base64.b64decode(base64_data)
        return file_bytes
    except Exception as e:
        raise ValueError(f"解码文件失败: {e}")

# 辅助函数：解码 base64 为文本
def decode_base64_text(base64_data, encoding='utf-8'):
    """
    解码 base64 文件数据为文本
    @param base64_data - base64 编码的字符串
    @param encoding - 文本编码，默认 utf-8
    @returns 解码后的文本
    """
    file_bytes = decode_base64_file(base64_data)
    if file_bytes is None:
        return None
    return file_bytes.decode(encoding)

# 辅助函数：检测文件类型
def detect_file_type(base64_data):
    """
    检测 base64 文件的类型
    @param base64_data - base64 编码的字符串（可以是 data URL 格式）
    @returns 文件 MIME 类型或 None
    """
    if isinstance(base64_data, str) and base64_data.startswith('data:'):
        # 从 data URL 中提取 MIME 类型
        mime_part = base64_data.split(',', 1)[0]
        if ':' in mime_part and ';' in mime_part:
            return mime_part.split(':')[1].split(';')[0]
    return None

# 输入数据
_input = ${inputJson}

`;

    // 添加用户代码
    wrappedCode += code;

    // 如果代码没有 main 函数调用，添加执行逻辑
    if (!hasMainCall) {
      wrappedCode += `

# 执行入口
if __name__ == "__main__":
    try:
`;
      if (hasMainFunction) {
        wrappedCode += `        result = main(_input)
`;
      } else {
        // 尝试调用与工具同名的函数
        wrappedCode += `        # 尝试调用工具函数
        func_name = "${this.definition.id.replace(/-/g, '_')}"
        if func_name in globals() and callable(globals()[func_name]):
            result = globals()[func_name](_input)
        elif 'execute' in globals() and callable(globals()['execute']):
            result = execute(_input)
        elif 'run' in globals() and callable(globals()['run']):
            result = run(_input)
        else:
            result = {"error": "No executable function found in the code"}
`;
      }

      wrappedCode += `        # 输出结果
        print("===JSON_OUTPUT===")
        print(json.dumps(result, ensure_ascii=False, default=str))
        print("===END_JSON_OUTPUT===")
    except Exception as e:
        import traceback
        error_result = {
            "error": str(e),
            "traceback": traceback.format_exc()
        }
        print("===JSON_OUTPUT===")
        print(json.dumps(error_result, ensure_ascii=False))
        print("===END_JSON_OUTPUT===")
`;
    }

    return wrappedCode;
  }
}
