/**
 * 全局记忆 API 端点
 */
import httpClient from '../client';

export interface GlobalMemory {
  id: string;
  name: string;
  category: 'rules' | 'brand' | 'organization' | 'custom';
  content: string;
  scope: 'global' | 'group';
  agentIds?: string[];
  priority: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGlobalMemoryInput {
  name: string;
  category: string;
  content: string;
  scope?: string;
  agentIds?: string[];
  priority?: number;
}

export interface UpdateGlobalMemoryInput {
  name?: string;
  category?: string;
  content?: string;
  scope?: string;
  agentIds?: string[];
  priority?: number;
  enabled?: boolean;
}

export const globalMemoryApi = {
  list: () => httpClient.get<GlobalMemory[]>('/api/global-memories').then(r => r.data),

  get: (id: string) => httpClient.get<GlobalMemory>(`/api/global-memories/${id}`).then(r => r.data),

  create: (input: CreateGlobalMemoryInput) =>
    httpClient.post<GlobalMemory>('/api/global-memories', input).then(r => r.data),

  update: (id: string, input: UpdateGlobalMemoryInput) =>
    httpClient.put<GlobalMemory>(`/api/global-memories/${id}`, input).then(r => r.data),

  delete: (id: string) => httpClient.delete<void>(`/api/global-memories/${id}`).then(r => r.data),

  reorder: (ids: string[]) =>
    httpClient.post<{ success: boolean }>('/api/global-memories/reorder', { ids }).then(r => r.data),
};

export default globalMemoryApi;
