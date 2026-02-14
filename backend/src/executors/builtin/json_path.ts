import type { BuiltinToolFunction } from '../../models/tool.types.js';

export const jsonPath: BuiltinToolFunction = (input) => {
  const { data, path: jsonPath, parseNested = true } = input as { 
    data: unknown; 
    path: string;
    parseNested?: boolean;
  };

  const startTime = Date.now();
  console.log(`[JsonPath] 开始执行:`, {
    path: jsonPath,
    dataType: typeof data,
    parseNested
  });

  if (data === undefined) {
    console.error('[JsonPath] 缺少数据参数');
    throw new Error('Data is required');
  }

  if (!jsonPath || typeof jsonPath !== 'string') {
    console.error('[JsonPath] 缺少路径参数');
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
    
    console.log(`[JsonPath] 解析路径: ${jsonPath} -> [${pathParts.join(', ')}]`);
    
    if (pathParts.length === 0) {
      const duration = Date.now() - startTime;
      console.log(`[JsonPath] 空路径, 返回原始数据, 耗时: ${duration}ms`);
      return {
        success: true,
        path: jsonPath,
        value: parsedData,
        type: typeof parsedData,
        _meta: { duration },
      };
    }

    const result = getValue(parsedData, pathParts);

    if (result && typeof result === 'object' && 'success' in result && result.success === false) {
      const duration = Date.now() - startTime;
      const error = 'error' in result ? result.error : 'Unknown error';
      console.error(`[JsonPath] 路径查找失败: ${error}, 耗时: ${duration}ms`);
      return { ...result, _meta: { duration } } as Record<string, unknown>;
    }

    const duration = Date.now() - startTime;
    console.log(`[JsonPath] 执行成功, 结果类型: ${typeof result}, 耗时: ${duration}ms`);
    return {
      success: true,
      path: jsonPath,
      value: result,
      type: typeof result,
      _meta: { duration },
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[JsonPath] 执行失败, 耗时: ${duration}ms:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      value: null,
      _meta: { duration },
    };
  }
};
