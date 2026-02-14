import type { BuiltinToolFunction } from '../../models/tool.types.js';

/**
 * 计算器工具
 * 支持基本数学运算
 */
export const calculator: BuiltinToolFunction = (input) => {
  const { expression } = input as { expression: string };

  if (!expression || typeof expression !== 'string') {
    throw new Error('Expression is required and must be a string');
  }

  const sanitized = expression.replace(/[^0-9+\-*/().%\s]/g, '');

  if (sanitized !== expression) {
    throw new Error('Expression contains invalid characters');
  }

  try {
    const result = Function(`"use strict"; return (${sanitized})`)();
    return {
      expression,
      result,
      type: typeof result,
    };
  } catch (error) {
    throw new Error(`Failed to evaluate expression: ${error}`);
  }
};
