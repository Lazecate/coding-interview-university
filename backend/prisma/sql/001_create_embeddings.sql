-- pgvector 扩展和 embeddings 表
-- 运行方式: psql -U postgres -d utenon -f prisma/sql/001_create_embeddings.sql

-- 启用 pgvector 扩展
CREATE EXTENSION IF NOT EXISTS vector;

-- 创建 embeddings 表
CREATE TABLE IF NOT EXISTS embeddings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agent_id TEXT,
  knowledge_base_id TEXT,
  source_type TEXT NOT NULL,            -- 'conversation' | 'knowledge'
  source_id TEXT,                        -- session ID 或 document ID
  chunk_index INT DEFAULT 0,
  content TEXT NOT NULL,
  embedding vector(768),                 -- 维度取决于 embedding 模型，默认 768 (nomic-embed-text)
  metadata JSONB DEFAULT '{}',
  content_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 向量检索索引（HNSW，无需预填充数据，适合增量插入场景）
CREATE INDEX IF NOT EXISTS idx_embeddings_vector
  ON embeddings USING hnsw (embedding vector_cosine_ops);

-- 全文检索索引
CREATE INDEX IF NOT EXISTS idx_embeddings_tsv
  ON embeddings USING gin(content_tsv);

-- 常用查询索引
CREATE INDEX IF NOT EXISTS idx_embeddings_source_type ON embeddings (source_type);
CREATE INDEX IF NOT EXISTS idx_embeddings_agent_id ON embeddings (agent_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_kb_id ON embeddings (knowledge_base_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_created_at ON embeddings (created_at);
