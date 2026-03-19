/**
 * HTTP 客户端
 * 基于 fetch 封装，支持请求/响应拦截器、错误处理
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export interface RequestConfig extends RequestInit {
  params?: Record<string, string | number | boolean>;
  timeout?: number;
}

export interface ApiResponse<T> {
  data: T;
  status: number;
  message?: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const createAbortController = (timeout: number): AbortController => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), timeout);
  return controller;
};

const buildQueryString = (params?: Record<string, string | number | boolean>): string => {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    searchParams.append(key, String(value));
  });
  return `?${searchParams.toString()}`;
};

const getAuthToken = (): string | null => {
  const stored = localStorage.getItem('utenon-auth');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      return parsed.state?.token || null;
    } catch {
      localStorage.removeItem('utenon-auth');
      return null;
    }
  }
  return null;
};

const request = async <T>(
  endpoint: string,
  config: RequestConfig = {}
): Promise<ApiResponse<T>> => {
  const { params, timeout = 30000, ...init } = config;
  const url = `${API_BASE_URL}${endpoint}${buildQueryString(params)}`;

  const controller = createAbortController(timeout);

  const hasBody = init.body !== undefined && init.body !== null;
  const isFormData = init.body instanceof FormData;

  const token = getAuthToken();

  const response = await fetch(url, {
    ...init,
    signal: controller.signal,
    headers: {
      ...(hasBody && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });

  let data: any = null;
  if (response.status === 204) {
    data = null;
  } else {
    data = await response.json();
  }

  if (!response.ok) {
    throw new ApiError(
      data?.message || data?.error || `HTTP Error: ${response.status}`,
      response.status,
      data?.code
    );
  }

  return {
    data,
    status: response.status,
    message: data?.message,
  };
};

export const httpClient = {
  get: <T>(endpoint: string, config?: RequestConfig) =>
    request<T>(endpoint, { ...config, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, config?: RequestConfig) => {
    const isFormData = body instanceof FormData;
    return request<T>(endpoint, {
      ...config,
      method: 'POST',
      body: isFormData ? body : (body ? JSON.stringify(body) : undefined),
    });
  },

  put: <T>(endpoint: string, body?: unknown, config?: RequestConfig) =>
    request<T>(endpoint, {
      ...config,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    }),

  delete: <T>(endpoint: string, config?: RequestConfig) =>
    request<T>(endpoint, { ...config, method: 'DELETE' }),
};

export default httpClient;
