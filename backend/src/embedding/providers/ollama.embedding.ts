/**
 * Ollama Embedding Provider
 * 使用本地 Ollama 服务生成向量，免费无需 API Key
 */

import type { EmbeddingProvider } from '../types.js';

export class OllamaEmbedding implements EmbeddingProvider {
  readonly name = 'ollama';
  readonly dimensions: number;

  private model: string;
  private baseUrl: string;

  constructor(options?: { model?: string; baseUrl?: string; dimensions?: number }) {
    this.model = options?.model || 'nomic-embed-text';
    this.baseUrl = options?.baseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    this.dimensions = options?.dimensions || 768;
  }

  async embed(texts: string[]): Promise<number[][]> {
    // 使用新版 /api/embed 接口（支持批量）
    const res = await fetch(`${this.baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.model, input: texts }),
    });

    if (!res.ok) {
      // 降级到旧版 /api/embeddings 接口（逐条）
      const results: number[][] = [];
      for (const text of texts) {
        const fallbackRes = await fetch(`${this.baseUrl}/api/embeddings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: this.model, prompt: text }),
        });
        if (!fallbackRes.ok) {
          throw new Error(`Ollama embedding failed: ${fallbackRes.status} ${fallbackRes.statusText}`);
        }
        const data = await fallbackRes.json() as { embedding: number[] };
        results.push(data.embedding);
      }
      return results;
    }

    const data = await res.json() as { embeddings: number[][] };
    return data.embeddings;
  }
}
