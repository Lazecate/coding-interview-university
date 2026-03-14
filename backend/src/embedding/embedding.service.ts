/**
 * Embedding 服务
 * 统一的 embedding 接口，支持多个 provider
 */

import type { EmbeddingProvider } from './types.js';
import { OllamaEmbedding } from './providers/ollama.embedding.js';
import { OpenAIEmbedding } from './providers/openai.embedding.js';

let instance: EmbeddingProvider | null = null;

/**
 * 根据环境变量创建 embedding provider
 * 优先级：EMBEDDING_PROVIDER 环境变量 > 自动检测
 */
function createProvider(): EmbeddingProvider {
  const providerType = process.env.EMBEDDING_PROVIDER || 'ollama';

  switch (providerType) {
    case 'openai':
      return new OpenAIEmbedding({
        model: process.env.EMBEDDING_MODEL,
        baseUrl: process.env.EMBEDDING_BASE_URL,
        apiKey: process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY,
        dimensions: process.env.EMBEDDING_DIMENSIONS
          ? parseInt(process.env.EMBEDDING_DIMENSIONS, 10)
          : undefined,
      });

    case 'ollama':
    default:
      return new OllamaEmbedding({
        model: process.env.EMBEDDING_MODEL || 'nomic-embed-text',
        baseUrl: process.env.OLLAMA_BASE_URL,
        dimensions: process.env.EMBEDDING_DIMENSIONS
          ? parseInt(process.env.EMBEDDING_DIMENSIONS, 10)
          : undefined,
      });
  }
}

/**
 * 获取 embedding 服务单例
 */
export function getEmbeddingService(): EmbeddingProvider {
  if (!instance) {
    instance = createProvider();
    console.log(`[EmbeddingService] Initialized provider: ${instance.name}, dimensions: ${instance.dimensions}`);
  }
  return instance;
}

/**
 * 便捷方法：直接对文本数组做 embedding
 */
export async function embed(texts: string[]): Promise<number[][]> {
  return getEmbeddingService().embed(texts);
}

export { type EmbeddingProvider } from './types.js';
