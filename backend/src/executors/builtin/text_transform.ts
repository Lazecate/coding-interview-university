import type { BuiltinToolFunction } from '../../models/tool.types.js';

/**
 * 文本转换工具
 * 支持大小写转换、编码等
 */
export const textTransform: BuiltinToolFunction = (input) => {
  const { text, operation } = input as { text: string; operation: string };

  if (!text || typeof text !== 'string') {
    throw new Error('Text is required and must be a string');
  }

  if (!operation || typeof operation !== 'string') {
    throw new Error('Operation is required');
  }

  let result: string;

  switch (operation) {
    case 'uppercase':
      result = text.toUpperCase();
      break;
    case 'lowercase':
      result = text.toLowerCase();
      break;
    case 'capitalize':
      result = text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
      break;
    case 'reverse':
      result = text.split('').reverse().join('');
      break;
    case 'trim':
      result = text.trim();
      break;
    case 'base64_encode':
      result = Buffer.from(text).toString('base64');
      break;
    case 'base64_decode':
      result = Buffer.from(text, 'base64').toString('utf-8');
      break;
    case 'url_encode':
      result = encodeURIComponent(text);
      break;
    case 'url_decode':
      result = decodeURIComponent(text);
      break;
    default:
      throw new Error(`Unknown operation: ${operation}`);
  }

  return {
    original: text,
    operation,
    result,
    length: result.length,
  };
};
