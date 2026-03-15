/**
 * 知识库 API 端点
 */
import httpClient from '../client';

export interface KnowledgeBase {
  id: string;
  name: string;
  description?: string;
  config?: Record<string, unknown>;
  status: string;
  documents?: KnowledgeDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDocument {
  id: string;
  knowledgeBaseId: string;
  filename: string;
  fileSize: number;
  mimeType?: string;
  chunkCount: number;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  error?: string;
  createdAt: string;
}

export interface SearchResult {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  similarity: number;
  rrfScore: number;
  createdAt: string;
}

export const knowledgeApi = {
  // 知识库 CRUD
  listBases: () =>
    httpClient.get<KnowledgeBase[]>('/api/knowledge-bases').then(r => r.data),

  getBase: (id: string) =>
    httpClient.get<KnowledgeBase>(`/api/knowledge-bases/${id}`).then(r => r.data),

  createBase: (input: { name: string; description?: string }) =>
    httpClient.post<KnowledgeBase>('/api/knowledge-bases', input).then(r => r.data),

  updateBase: (id: string, input: { name?: string; description?: string; status?: string }) =>
    httpClient.put<KnowledgeBase>(`/api/knowledge-bases/${id}`, input).then(r => r.data),

  deleteBase: (id: string) =>
    httpClient.delete<void>(`/api/knowledge-bases/${id}`).then(r => r.data),

  // 文档管理
  listDocuments: (kbId: string) =>
    httpClient.get<KnowledgeDocument[]>(`/api/knowledge-bases/${kbId}/documents`).then(r => r.data),

  uploadDocument: (kbId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return httpClient.post<KnowledgeDocument>(
      `/api/knowledge-bases/${kbId}/documents`,
      formData,
    ).then(r => r.data);
  },

  deleteDocument: (kbId: string, docId: string) =>
    httpClient.delete<void>(`/api/knowledge-bases/${kbId}/documents/${docId}`).then(r => r.data),

  // 检索测试
  search: (kbId: string, query: string, topK?: number) =>
    httpClient.post<{ results: SearchResult[] }>(
      `/api/knowledge-bases/${kbId}/search`,
      { query, topK },
    ).then(r => r.data),
};

export default knowledgeApi;
