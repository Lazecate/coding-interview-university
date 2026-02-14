import type { BuiltinToolFunction } from '../../models/tool.types.js';

function cleanText(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&mdash;/g, '-')
    .replace(/&middot;/g, '.')
    .replace(/[|\|]/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[if[^\]]*\]>/g, '')
    .replace(/<!\[endif\]>/g, '')
    .trim();
}

export const textTransform: BuiltinToolFunction = (input) => {
  const { text, operation } = input as { text: string; operation: string };

  const startTime = Date.now();
  console.log(`[TextTransform] 开始执行:`, {
    operation,
    textLength: text?.length || 0,
    textPreview: text?.substring(0, 50) + (text?.length > 50 ? '...' : '')
  });

  if (!text || typeof text !== 'string') {
    console.error('[TextTransform] 缺少文本或类型错误');
    throw new Error('Text is required and must be a string');
  }

  if (!operation || typeof operation !== 'string') {
    console.error('[TextTransform] 缺少操作类型');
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
    case 'clean':
      result = cleanText(text);
      break;
    default:
      console.error(`[TextTransform] 未知操作: ${operation}`);
      throw new Error(`Unknown operation: ${operation}`);
  }

  const duration = Date.now() - startTime;
  console.log(`[TextTransform] 执行完成:`, {
    operation,
    originalLength: text.length,
    resultLength: result.length,
    duration: `${duration}ms`
  });

  return {
    original: text,
    operation,
    result,
    length: result.length,
    _meta: {
      duration,
    }
  };
};
