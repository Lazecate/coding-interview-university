import type { BuiltinToolFunction } from '../../models/tool.types.js';

export const calculator: BuiltinToolFunction = (input) => {
  const { expression } = input as { expression: string };

  const startTime = Date.now();
  console.log(`[Calculator] 开始执行: expression="${expression}"`);

  if (!expression || typeof expression !== 'string') {
    console.error('[Calculator] 缺少表达式或类型错误');
    throw new Error('Expression is required and must be a string');
  }

  const sanitized = expression.replace(/[^0-9+\-*/().%\s]/g, '');

  if (sanitized !== expression) {
    console.error(`[Calculator] 表达式包含非法字符: "${expression}" -> "${sanitized}"`);
    throw new Error('Expression contains invalid characters');
  }

  try {
    const result = Function(`"use strict"; return (${sanitized})`)();
    const duration = Date.now() - startTime;
    console.log(`[Calculator] 计算结果: ${expression} = ${result}, 耗时: ${duration}ms`);
    
    return {
      expression,
      result,
      type: typeof result,
      _meta: {
        duration,
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[Calculator] 计算失败, 耗时: ${duration}ms:`, error);
    throw new Error(`Failed to evaluate expression: ${error}`);
  }
};
