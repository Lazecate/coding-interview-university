import type { BuiltinToolFunction } from '../../models/tool.types.js';

export const httpRequest: BuiltinToolFunction = async (input) => {
  const { 
    url, 
    method = 'GET', 
    headers = {}, 
    body, 
    timeout = 30000 
  } = input as {
    url: string;
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
    headers?: Record<string, string>;
    body?: any;
    timeout?: number;
  };

  const startTime = Date.now();
  console.log(`[HttpRequest] 开始执行:`, {
    url,
    method,
    headers,
    hasBody: !!body,
    timeout
  });

  if (!url) {
    console.error('[HttpRequest] 缺少 URL 参数');
    return {
      success: false,
      error: 'URL 是必需参数',
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    const options: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      signal: controller.signal,
    };

    if (body && method !== 'GET') {
      options.body = typeof body === 'string' ? body : JSON.stringify(body);
      console.log(`[HttpRequest] 请求体大小: ${options.body.length} 字符`);
    }

    console.log(`[HttpRequest] 发送 ${method} 请求到 ${url}...`);
    const response = await fetch(url, options);
    clearTimeout(timeoutId);

    const contentType = response.headers.get('content-type') || '';
    let data: any;

    console.log(`[HttpRequest] 收到响应: ${response.status} ${response.statusText}`);
    console.log(`[HttpRequest] Content-Type: ${contentType}`);

    if (contentType.includes('application/json')) {
      data = await response.json();
      console.log(`[HttpRequest] JSON 数据:`, typeof data === 'object' ? `Object with ${Object.keys(data).length} keys` : data);
    } else if (contentType.includes('text/')) {
      data = await response.text();
      console.log(`[HttpRequest] 文本数据: ${data.length} 字符`);
    } else {
      data = await response.text();
      console.log(`[HttpRequest] 原始数据: ${data.length} 字符`);
    }

    const duration = Date.now() - startTime;
    console.log(`[HttpRequest] 执行完成, 耗时: ${duration}ms`);

    return {
      success: response.ok,
      status: response.status,
      statusText: response.statusText,
      headers: Object.fromEntries(response.headers.entries()),
      data,
      _meta: {
        duration,
        contentType,
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    
    if (error instanceof Error && error.name === 'AbortError') {
      console.error(`[HttpRequest] 请求超时, 耗时: ${duration}ms`);
      return {
        success: false,
        error: '请求超时',
        timeout,
      };
    }
    
    console.error(`[HttpRequest] 请求失败, 耗时: ${duration}ms:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'HTTP 请求失败',
    };
  }
};
