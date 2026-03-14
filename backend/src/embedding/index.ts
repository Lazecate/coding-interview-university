/**
 * Embedding 模块入口
 */
export { getEmbeddingService, embed } from './embedding.service.js';
export { vectorStore } from './vector-store.js';
export { chunkText } from './chunker.js';
export { summarizeConversation } from './summarizer.js';
export type {
  EmbeddingProvider,
  SearchParams,
  SearchResult,
  HybridSearchParams,
  HybridSearchResult,
  InsertParams,
} from './types.js';
