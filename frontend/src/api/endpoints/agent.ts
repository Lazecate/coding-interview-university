/**
 * Agent API 端点
 */
import httpClient from '../client';
import type { Agent, CreateAgentInput, UpdateAgentInput } from '../../types';

interface ListResponse<T> {
  items: T[];
  total: number;
}

export const agentApi = {
  list: () => httpClient.get<ListResponse<Agent>>('/api/agents'),

  get: (id: string) => httpClient.get<Agent>(`/api/agents/${id}`),

  create: (input: CreateAgentInput) => httpClient.post<Agent>('/api/agents', input),

  update: (id: string, input: UpdateAgentInput) =>
    httpClient.put<Agent>(`/api/agents/${id}`, input),

  delete: (id: string) => httpClient.delete<void>(`/api/agents/${id}`),
};

export default agentApi;
