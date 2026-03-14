/**
 * OpenAI Embedding Provider
 * 使用 OpenAI text-embedding-3-small 或兼容 API
 */

import type { EmbeddingProvider } from '../types.js';

export class OpenAIEmbedding implements EmbeddingProvider {
  readonly name = 'openai';
  readonly dimensions: number;

  private model: string;
  private baseUrl: string;
  private apiKey: string;

  constructor(options?: { model?: string; baseUrl?: string; apiKey?: string; dimensions?: number }) {
    this.model = options?.model || 'text-embedding-3-small';
    this.baseUrl = options?.baseUrl || 'https://api.openai.com/v1';
    this.apiKey = options?.apiKey || process.env.OPENAI_API_KEY || '';
    this.dimensions = options?.dimensions || 1536;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        input: texts,
        dimensions: this.dimensions,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI embedding failed: ${res.status} ${res.statusText}`);
    }

    const data = await res.json() as {
      data: Array<{ embedding: number[]; index: number }>;
    };

    return data.data
      .sort((a, b) => a.index - b.index)
      .map((d) => d.embedding);
  }
}
