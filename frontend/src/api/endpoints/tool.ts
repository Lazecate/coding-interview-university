/**
 * Tool API 端点
 */
import httpClient from '../client';
import type { Tool, CreateToolInput, UpdateToolInput, ExecuteToolInput, ToolResult } from '../../types';

interface ListResponse<T> {
  items: T[];
  total: number;
}

export const toolApi = {
  list: () => httpClient.get<ListResponse<Tool>>('/api/tools'),

  get: (id: string) => httpClient.get<Tool>(`/api/tools/${id}`),

  create: (input: CreateToolInput) => httpClient.post<Tool>('/api/tools', input),

  update: (id: string, input: UpdateToolInput) =>
    httpClient.put<Tool>(`/api/tools/${id}`, input),

  delete: (id: string) => httpClient.delete<void>(`/api/tools/${id}`),

  execute: (input: ExecuteToolInput) =>
    httpClient.post<ToolResult>(`/api/tools/${input.toolId}/execute`, input.input),
};

export default toolApi;
