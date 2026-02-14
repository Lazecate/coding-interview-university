/**
 * Skill API 端点
 */
import httpClient from '../client';
import type { Skill, CreateSkillInput, ExecuteSkillInput, ExecutionResult } from '../../types';

interface ListResponse<T> {
  items: T[];
  total: number;
}

export const skillApi = {
  list: () => httpClient.get<ListResponse<Skill>>('/api/skills'),

  get: (id: string) => httpClient.get<Skill>(`/api/skills/${id}`),

  create: (input: CreateSkillInput) => httpClient.post<Skill>('/api/skills', input),

  update: (id: string, input: Partial<CreateSkillInput>) =>
    httpClient.put<Skill>(`/api/skills/${id}`, input),

  delete: (id: string) => httpClient.delete<void>(`/api/skills/${id}`),

  execute: (input: ExecuteSkillInput) =>
    httpClient.post<ExecutionResult>(`/api/skills/${input.skillId}/execute`, input.input),
};

export default skillApi;
