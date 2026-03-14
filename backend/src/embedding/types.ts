/**
 * Embedding 服务类型定义
 */

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface EmbeddingRecord {
  id: string;
  agentId?: string;
  knowledgeBaseId?: string;
  sourceType: 'conversation' | 'knowledge';
  sourceId?: string;
  chunkIndex: number;
  content: string;
  embedding?: number[];
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface SearchParams {
  embedding: number[];
  sourceType: 'conversation' | 'knowledge';
  agentId?: string;
  knowledgeBaseIds?: string[];
  topK: number;
  threshold: number;
}

export interface HybridSearchParams extends SearchParams {
  query: string;
  vectorWeight?: number;
  textWeight?: number;
}

export interface SearchResult {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  similarity: number;
  createdAt: Date;
}

export interface HybridSearchResult extends SearchResult {
  rrfScore: number;
}

export interface InsertParams {
  agentId?: string;
  knowledgeBaseId?: string;
  sourceType: 'conversation' | 'knowledge';
  sourceId?: string;
  chunkIndex?: number;
  content: string;
  embedding: number[];
  metadata?: Record<string, unknown>;
}
