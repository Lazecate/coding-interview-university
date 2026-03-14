/**
 * 向量存储服务
 * 基于 PostgreSQL pgvector 的向量存储和检索
 */

import { prisma } from '../config/database.js';
import type {
  InsertParams,
  SearchParams,
  SearchResult,
  HybridSearchParams,
  HybridSearchResult,
} from './types.js';

export class VectorStore {
  /**
   * 插入单条向量记录
   */
  async insert(params: InsertParams): Promise<void> {
    const vectorStr = `[${params.embedding.join(',')}]`;
    await prisma.$executeRawUnsafe(`
      INSERT INTO embeddings (id, agent_id, knowledge_base_id, source_type, source_id,
                              chunk_index, content, embedding, metadata)
      VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7::vector, $8::jsonb)
    `,
      params.agentId || null,
      params.knowledgeBaseId || null,
      params.sourceType,
      params.sourceId || null,
      params.chunkIndex || 0,
      params.content,
      vectorStr,
      JSON.stringify(params.metadata || {}),
    );
  }

  /**
   * 批量插入向量记录
   */
  async insertBatch(records: InsertParams[]): Promise<void> {
    await prisma.$transaction(
      records.map((record) => {
        const vectorStr = `[${record.embedding.join(',')}]`;
        return prisma.$executeRawUnsafe(`
          INSERT INTO embeddings (id, agent_id, knowledge_base_id, source_type, source_id,
                                  chunk_index, content, embedding, metadata)
          VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7::vector, $8::jsonb)
        `,
          record.agentId || null,
          record.knowledgeBaseId || null,
          record.sourceType,
          record.sourceId || null,
          record.chunkIndex || 0,
          record.content,
          vectorStr,
          JSON.stringify(record.metadata || {}),
        );
      })
    );
  }

  /**
   * 纯向量相似度检索
   */
  async search(params: SearchParams): Promise<SearchResult[]> {
    const vectorStr = `[${params.embedding.join(',')}]`;

    const conditions: string[] = [`source_type = $2`];
    const values: unknown[] = [vectorStr, params.sourceType];
    let paramIndex = 3;

    if (params.agentId) {
      conditions.push(`agent_id = $${paramIndex}`);
      values.push(params.agentId);
      paramIndex++;
    }

    if (params.knowledgeBaseIds && params.knowledgeBaseIds.length > 0) {
      conditions.push(`knowledge_base_id = ANY($${paramIndex}::text[])`);
      values.push(params.knowledgeBaseIds);
      paramIndex++;
    }

    conditions.push(`1 - (embedding <=> $1::vector) > $${paramIndex}`);
    values.push(params.threshold);
    paramIndex++;

    values.push(params.topK);

    const whereClause = conditions.join(' AND ');

    const results = await prisma.$queryRawUnsafe<SearchResult[]>(`
      SELECT id, content, metadata, created_at as "createdAt",
             1 - (embedding <=> $1::vector) as similarity
      FROM embeddings
      WHERE ${whereClause}
      ORDER BY embedding <=> $1::vector
      LIMIT $${paramIndex}
    `, ...values);

    return results;
  }

  /**
   * 混合检索：向量 + 全文检索 + RRF 融合
   */
  async hybridSearch(params: HybridSearchParams): Promise<HybridSearchResult[]> {
    const vectorStr = `[${params.embedding.join(',')}]`;
    const vectorWeight = params.vectorWeight ?? 0.6;
    const textWeight = params.textWeight ?? 0.4;

    const results = await prisma.$queryRawUnsafe<HybridSearchResult[]>(`
      WITH vector_results AS (
        SELECT id, content, metadata, created_at,
               1 - (embedding <=> $1::vector) as vec_score,
               ROW_NUMBER() OVER (ORDER BY embedding <=> $1::vector) as vec_rank
        FROM embeddings
        WHERE knowledge_base_id = ANY($2::text[])
          AND source_type = 'knowledge'
          AND 1 - (embedding <=> $1::vector) > $3
        ORDER BY embedding <=> $1::vector
        LIMIT 20
      ),
      text_results AS (
        SELECT id, content, metadata, created_at,
               ts_rank(content_tsv, plainto_tsquery('simple', $4)) as text_score,
               ROW_NUMBER() OVER (
                 ORDER BY ts_rank(content_tsv, plainto_tsquery('simple', $4)) DESC
               ) as text_rank
        FROM embeddings
        WHERE knowledge_base_id = ANY($2::text[])
          AND source_type = 'knowledge'
          AND content_tsv @@ plainto_tsquery('simple', $4)
        LIMIT 20
      )
      SELECT
        COALESCE(v.id, t.id) as id,
        COALESCE(v.content, t.content) as content,
        COALESCE(v.metadata, t.metadata) as metadata,
        COALESCE(v.created_at, t.created_at) as "createdAt",
        COALESCE(v.vec_score, 0) as similarity,
        COALESCE($5::float / (60 + v.vec_rank), 0) +
        COALESCE($6::float / (60 + t.text_rank), 0) as "rrfScore"
      FROM vector_results v
      FULL OUTER JOIN text_results t ON v.id = t.id
      ORDER BY "rrfScore" DESC
      LIMIT $7
    `,
      vectorStr,
      params.knowledgeBaseIds || [],
      params.threshold,
      params.query,
      vectorWeight,
      textWeight,
      params.topK,
    );

    return results;
  }

  /**
   * 删除指定来源的所有向量
   */
  async deleteBySource(sourceType: string, sourceId: string): Promise<void> {
    await prisma.$executeRawUnsafe(
      `DELETE FROM embeddings WHERE source_type = $1 AND source_id = $2`,
      sourceType,
      sourceId,
    );
  }

  /**
   * 删除指定知识库的所有向量
   */
  async deleteByKnowledgeBase(knowledgeBaseId: string): Promise<void> {
    await prisma.$executeRawUnsafe(
      `DELETE FROM embeddings WHERE knowledge_base_id = $1`,
      knowledgeBaseId,
    );
  }

  /**
   * 删除指定 Agent 的所有记忆向量
   */
  async deleteByAgent(agentId: string): Promise<void> {
    await prisma.$executeRawUnsafe(
      `DELETE FROM embeddings WHERE agent_id = $1 AND source_type = 'conversation'`,
      agentId,
    );
  }
}

export const vectorStore = new VectorStore();
