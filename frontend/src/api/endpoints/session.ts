/**
 * Session API 端点
 */
import httpClient from '../client';
import type { Session, CreateSessionInput, SendMessageInput, Message } from '../../types';

interface ListResponse<T> {
  items: T[];
  total: number;
}

export const sessionApi = {
  list: () => httpClient.get<Session[]>('/api/sessions'),

  get: (id: string) => httpClient.get<Session>(`/api/sessions/${id}`),

  create: (input: CreateSessionInput) => httpClient.post<Session>('/api/sessions', input),

  delete: (id: string) => httpClient.delete<void>(`/api/sessions/${id}`),

  getMessages: (sessionId: string) =>
    httpClient.get<ListResponse<Message>>(`/api/sessions/${sessionId}/messages`),

  sendMessage: (sessionId: string, input: SendMessageInput) =>
    httpClient.post<Message>(`/api/sessions/${sessionId}/messages`, input),
};

export default sessionApi;
