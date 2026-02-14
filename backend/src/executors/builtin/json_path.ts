import type { BuiltinToolFunction } from '../../models/tool.types.js';

/**
 * JSON Path 工具
 * 从 JSON 数据中提取值，支持嵌套 JSON 字符串解析
 */
export const jsonPath: BuiltinToolFunction = (input) => {
  const { data, path: jsonPath, parseNested = true } = input as { 
    data: unknown; 
    path: string;
    parseNested?: boolean;
  };

  if (data === undefined) {
    throw new Error('Data is required');
  }

  if (!jsonPath || typeof jsonPath !== 'string') {
    throw new Error('Path is required and must be a string');
  }

  const parsePath = (pathStr: string): (string | number)[] => {
    const parts: (string | number)[] = [];
    const regex = /(\w+)|\[(\d+)\]|\['([^']+)'\]|\["([^"]+)"\]/g;
    let match;
    
    while ((match = regex.exec(pathStr.replace(/^\$\.?/, ''))) !== null) {
      if (match[1]) parts.push(match[1]);
      else if (match[2]) parts.push(parseInt(match[2], 10));
      else if (match[3]) parts.push(match[3]);
      else if (match[4]) parts.push(match[4]);
    }
    
    return parts;
  };

  const tryParseJson = (value: unknown): unknown => {
    if (typeof value === 'string' && parseNested) {
      try {
        const trimmed = value.trim();
        if ((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
            (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
          return JSON.parse(trimmed);
        }
      } catch {
        return value;
      }
    }
    return value;
  };

  const getValue = (obj: unknown, parts: (string | number)[]): unknown => {
    let result: unknown = obj;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      
      result = tryParseJson(result);
      
      if (result === null || result === undefined) {
        return {
          success: false,
          error: `Path not found at part: ${part}`,
          value: null,
        };
      }

      if (typeof part === 'number') {
        if (Array.isArray(result)) {
          result = result[part];
        } else {
          return {
            success: false,
            error: `Expected array but got ${typeof result}`,
            value: null,
          };
        }
      } else {
        if (typeof result !== 'object' || Array.isArray(result)) {
          return {
            success: false,
            error: `Cannot access property "${part}" on ${Array.isArray(result) ? 'array' : typeof result}`,
            value: null,
          };
        }
        result = (result as Record<string, unknown>)[part];
      }
    }

    return tryParseJson(result);
  };

  try {
    const parsedData = tryParseJson(data);
    const pathParts = parsePath(jsonPath);
    
    if (pathParts.length === 0) {
      return {
        success: true,
        path: jsonPath,
        value: parsedData,
        type: typeof parsedData,
      };
    }

    const result = getValue(parsedData, pathParts);

    if (result && typeof result === 'object' && 'success' in result && result.success === false) {
      return result;
    }

    return {
      success: true,
      path: jsonPath,
      value: result,
      type: typeof result,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      value: null,
    };
  }
};
