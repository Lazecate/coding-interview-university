# Utenon 功能实现路线图

> 基于 2026-03-14 架构评审讨论整理，包含具体实现方案和关键代码。
> 最后更新：2026-03-14

---

## 实施状态总览

| Phase | 功能 | 状态 | 说明 |
|-------|------|------|------|
| 0 | 安全加固 | ✅ 已完成 | .gitignore、凭据环境变量化、CORS、路径穿越修复、输入校验、Rate Limit、Helmet、Redis 认证、Prisma 索引、Docker 安全、XSS 修复 |
| 1 | 全局记忆 | ✅ 已完成 | GlobalMemory 模型、服务层、API、chat.service 注入、前端管理 UI |
| 2 | Embedding 基础设施 | ✅ 已完成 | Ollama/OpenAI 适配器、向量存储（HNSW 索引）、混合检索（RRF）、文本分块器、对话摘要器、pgvector SQL |
| 3a | Agent 私有记忆 | ✅ 已完成 | BullMQ 异步摘要任务、memory worker、chat.service 检索注入 + 触发、Agent 配置扩展（longTerm）、前端记忆设置 UI |
| 3b | 知识库（RAG） | ✅ 已完成 | KnowledgeBase/Document 模型、服务层、API（含文档上传和检索测试）、knowledge worker（支持 PDF/Word）、search_knowledge_base 内置工具、前端管理页（含状态轮询）、Agent 设置知识库选择器 |
| 4 | Agent Delegate | ✅ 已完成 | delegate_to_agent + delegate_parallel 两个内置工具 |
| 5 | Human-in-the-Loop + WebSocket | 📋 待实施 | 方案已设计，等现有功能调试完备后实施 |
| 6 | Skill Loop 步骤 | 📋 低优先级 | 方案已设计，按需实施 |

### 待部署前的准备

- [ ] 运行 `npx prisma db push` 或 `prisma migrate dev` 同步数据库 schema（GlobalMemory、KnowledgeBase、KnowledgeDocument）
- [ ] 运行 `psql -f prisma/sql/001_create_embeddings.sql` 创建 pgvector embeddings 表
- [ ] 确保 PostgreSQL 已安装 `vector` 扩展（`CREATE EXTENSION vector`）
- [ ] 拉取 Ollama embedding 模型：`ollama pull nomic-embed-text`
- [ ] 配置 `.env` 中的 `EMBEDDING_PROVIDER`、`EMBEDDING_MODEL` 等变量
- [ ] 在 worker 启动代码中调用 `startMemoryWorker()` 和 `startKnowledgeWorker()`

### 已知待优化项

- [ ] 中文全文检索：当前用 `simple` 分词器，中文效果有限，后续加 `zhparser` 或 `pg_bigm`
- [ ] Reranker 精排：混合检索后可加 `bge-reranker-v2-m3` 二次排序
- [ ] 知识库文件清理：删除 KB/文档时未清理 `uploads/knowledge/` 下的物理文件
- [ ] 记忆去重：memory worker 未检查同一 sessionId 是否已存在记忆

---

## 目录

1. [全局记忆](#1-全局记忆)
2. [Agent 私有记忆](#2-agent-私有记忆)
3. [知识库（RAG）](#3-知识库rag)
4. [Skill Human-in-the-Loop](#4-skill-human-in-the-loop)
5. [Agent 任务分派（Delegate）](#5-agent-任务分派delegate)
6. [WebSocket 双向通信](#6-websocket-双向通信)
7. [Skill Loop 步骤](#7-skill-loop-步骤)
8. [实施优先级](#8-实施优先级)

---

## 1. 全局记忆

### 定位

精炼的、每次对话都全量加载到 system prompt 的内容。如组织规则、品牌资产、编码规范等。纯文本存储，不需要向量化。

### 数据模型

```prisma
model GlobalMemory {
  id        String   @id @default(cuid())
  name      String               // "品牌指南"、"编码规范"
  category  String               // rules | brand | organization | custom
  content   String               // Markdown 文本
  scope     String   @default("global")  // global | group
  agentIds  Json?                // scope=group 时，指定哪些 Agent 可见
  priority  Int      @default(0) // 注入顺序
  enabled   Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([scope])
  @@index([enabled])
  @@map("global_memories")
}
```

### 涉及改动

| 模块 | 文件 | 改动 |
|------|------|------|
| 数据模型 | `prisma/schema.prisma` | 新增 GlobalMemory 模型 |
| 服务层 | `src/services/global-memory.service.ts` | **新建**，CRUD + 按 agentId 查询 |
| API 路由 | `src/api/routes/global-memory.ts` | **新建**，REST API |
| 注册路由 | `src/app.ts` | 注册 globalMemoryRoutes |
| **核心注入** | `src/services/chat.service.ts` | `buildMessages` 中注入 |
| 前端 API | `frontend/src/api/endpoints/globalMemory.ts` | **新建** |
| 前端 UI | `frontend/src/pages/SettingsPage.tsx` | 加"全局记忆"tab |

### 关键代码

**服务层查询：**

```typescript
// global-memory.service.ts
async getForAgent(agentId: string): Promise<GlobalMemory[]> {
  return prisma.globalMemory.findMany({
    where: {
      enabled: true,
      OR: [
        { scope: 'global' },
        {
          scope: 'group',
          agentIds: { array_contains: agentId }
        },
      ],
    },
    orderBy: { priority: 'asc' },
  });
}
```

**注入逻辑（chat.service.ts 的 buildMessages 中，在 systemPrompt 之后、历史消息之前）：**

```typescript
const memories = await globalMemoryService.getForAgent(agentId);
if (memories.length > 0) {
  const memoryContent = memories
    .sort((a, b) => a.priority - b.priority)
    .map(m => `## ${m.name}\n${m.content}`)
    .join('\n\n');
  messages.push({
    role: 'system',
    content: `以下是你必须遵循的规则和参考信息：\n\n${memoryContent}`,
  });
}
```

### 前端管理

在 SettingsPage 中增加"全局记忆"tab，支持：
- 列表展示所有记忆条目
- 新建/编辑：name、category（下拉选择）、scope（global/group）、Markdown 编辑器
- scope=group 时展示 Agent 多选器
- 启用/禁用开关
- 拖拽排序（priority）

### 工作量：~300 行

---

## 2. Agent 私有记忆

### 定位

将历史对话向量化压缩，归属单个 Agent。每次对话时自动检索相关历史记忆注入 context。

### 前置依赖

- PostgreSQL pgvector 扩展
- Embedding 服务（Ollama nomic-embed-text 或 OpenAI text-embedding-3-small）

### 数据模型

```prisma
model AgentMemory {
  id        String   @id @default(cuid())
  agentId   String
  sessionId String?
  summary   String               // LLM 生成的对话摘要
  embedding Unsupported("vector(768)")  // pgvector
  metadata  Json?                // { messageCount, topic, ... }
  createdAt DateTime @default(now())
  agent     Agent    @relation(fields: [agentId], references: [id])

  @@index([agentId])
  @@map("agent_memories")
}
```

> Prisma 不原生支持 vector 类型，用 `Unsupported` 声明，检索用 raw SQL。

### Embedding 基础设施（与知识库共享）

```typescript
// src/embedding/embedding.service.ts
export interface EmbeddingProvider {
  embed(texts: string[]): Promise<number[][]>;
  dimensions: number;
}

// Ollama 实现（推荐，本地免费）
export class OllamaEmbedding implements EmbeddingProvider {
  dimensions = 768;
  private model = 'nomic-embed-text';
  private baseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';

  async embed(texts: string[]): Promise<number[][]> {
    const results: number[][] = [];
    for (const text of texts) {
      const res = await fetch(`${this.baseUrl}/api/embeddings`, {
        method: 'POST',
        body: JSON.stringify({ model: this.model, prompt: text }),
      });
      const data = await res.json();
      results.push(data.embedding);
    }
    return results;
  }
}
```

```typescript
// src/embedding/vector-store.ts
export class VectorStore {
  async insert(params: {
    agentId?: string;
    sourceType: string;       // 'conversation' | 'knowledge'
    sourceId?: string;
    knowledgeBaseId?: string;
    chunkIndex?: number;
    content: string;
    embedding: number[];
    metadata?: Record<string, unknown>;
  }) {
    const vectorStr = `[${params.embedding.join(',')}]`;
    await prisma.$executeRawUnsafe(`
      INSERT INTO embeddings (id, agent_id, source_type, source_id, knowledge_base_id,
                              chunk_index, content, embedding, metadata)
      VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7::vector, $8::jsonb)
    `, params.agentId, params.sourceType, params.sourceId, params.knowledgeBaseId,
       params.chunkIndex || 0, params.content, vectorStr,
       JSON.stringify(params.metadata || {}));
  }

  async search(params: {
    agentId?: string;
    knowledgeBaseIds?: string[];
    sourceType: string;
    embedding: number[];
    topK: number;
    threshold: number;
  }) {
    const vectorStr = `[${params.embedding.join(',')}]`;
    return prisma.$queryRawUnsafe(`
      SELECT id, content, metadata, created_at,
             1 - (embedding <=> $1::vector) as similarity
      FROM embeddings
      WHERE source_type = $2
        AND ($3::text IS NULL OR agent_id = $3)
        AND 1 - (embedding <=> $1::vector) > $4
      ORDER BY embedding <=> $1::vector
      LIMIT $5
    `, vectorStr, params.sourceType, params.agentId || null,
       params.threshold, params.topK);
  }
}
```

### 涉及改动

| 模块 | 文件 | 改动 |
|------|------|------|
| 基础设施 | SQL migration | `CREATE EXTENSION vector` + embeddings 表 + 索引 |
| 数据模型 | `prisma/schema.prisma` | 新增 AgentMemory |
| Embedding 服务 | `src/embedding/embedding.service.ts` | **新建**，Ollama/OpenAI 适配 |
| 向量存储 | `src/embedding/vector-store.ts` | **新建**，存储 + 相似度检索（raw SQL） |
| 摘要生成 | `src/embedding/summarizer.ts` | **新建**，调 LLM 压缩对话 |
| 异步任务 | `src/queue/memory.queue.ts` | **新建**，BullMQ 任务定义 |
| Worker | `src/worker/memory.worker.ts` | **新建**，处理摘要+embedding |
| **触发入口** | `src/services/chat.service.ts` | chatStream 结束后 `addMemoryTask()` |
| **检索注入** | `src/services/chat.service.ts` | buildMessages 中检索相关记忆 |
| Agent 配置 | `src/models/agent.types.ts` | memory 配置加 `longTerm: { enabled, topK }` |
| 前端 | Agent 设置页 | 加长期记忆开关 |

### 关键代码

**触发（chatStream 结束后，异步不阻塞）：**

```typescript
// chat.service.ts
if (config.memory?.longTerm?.enabled) {
  addMemoryTask({
    agentId,
    sessionId: session.id,
    messages: messages.slice(-20),
  }).catch(err => console.error('[ChatService] Failed to queue memory task:', err));
}
```

**Worker 处理：**

```typescript
// memory.worker.ts
async function processMemoryJob(job: Job) {
  const { agentId, sessionId, messages } = job.data;

  // 1. 用 LLM 生成摘要
  const summary = await summarizer.summarize(messages);

  // 2. Embedding
  const vector = await embeddingService.embed([summary]);

  // 3. 存入 pgvector
  await vectorStore.insert({
    agentId,
    sourceType: 'conversation',
    sourceId: sessionId,
    content: summary,
    embedding: vector[0],
    metadata: { messageCount: messages.length },
  });
}
```

**检索注入（buildMessages 中，在全局记忆之后、短期记忆之前）：**

```typescript
if (config.memory?.longTerm?.enabled) {
  const queryVector = await embeddingService.embed([currentMessage]);
  const relevantMemories = await vectorStore.search({
    agentId,
    sourceType: 'conversation',
    embedding: queryVector[0],
    topK: config.memory.longTerm.topK || 5,
    threshold: 0.7,
  });

  if (relevantMemories.length > 0) {
    const memoryText = relevantMemories
      .map(m => `[${new Date(m.created_at).toLocaleDateString()}] ${m.content}`)
      .join('\n');
    messages.push({
      role: 'system',
      content: `以下是你与该用户的相关历史记忆：\n${memoryText}`,
    });
  }
}
```

### 失败重试

使用 BullMQ 自带的重试机制（已配置 `attempts: 3, backoff: exponential`）。失败不影响对话本身，只是该轮对话不进入长期记忆。可在前端 Agent 详情页展示记忆同步状态。

### 工作量：~600 行（含 embedding 基础设施 ~200 行）

---

## 3. 知识库（RAG）

### 定位

外挂的大量文档/网页内容，向量化存储，Agent 通过内置工具按需检索。不是默认加载，而是 LLM 自己决定什么时候查。

### 设计决策

- **工具维度**：知识库查询注册为内置工具 `search_knowledge_base`，和 `calculator`、`http_request` 一样
- Agent 通过 `allowedTools` + `allowedKnowledgeBases` 配置可查哪些知识库
- Skill 的 `tool_call` 步骤也能直接调用，无需特殊处理
- **混合检索**：向量检索 + 全文检索 + RRF 融合，全在 PostgreSQL 内完成

### 检索架构

```
用户 query
  ├── embedding → pgvector 余弦相似度 → 语义结果 + 排名
  ├── tsvector  → pg 全文检索 ts_rank  → 关键词结果 + 排名
  └── RRF(Reciprocal Rank Fusion)      → 合并排序 → Top K
```

零额外依赖（不需要 Elasticsearch），PostgreSQL 原生支持。

后续可选增强：
- Phase 2：加 `zhparser` pg 扩展，提升中文分词质量
- Phase 3：加 Reranker 精排（Ollama 跑 `bge-reranker-v2-m3`）

### 数据模型

```prisma
model KnowledgeBase {
  id          String              @id @default(cuid())
  name        String              @unique
  description String?
  config      Json?               // { chunkSize, overlap, embeddingModel }
  status      String              @default("active")
  createdAt   DateTime            @default(now())
  updatedAt   DateTime            @updatedAt
  documents   KnowledgeDocument[]

  @@map("knowledge_bases")
}

model KnowledgeDocument {
  id              String   @id @default(cuid())
  knowledgeBaseId String
  filename        String
  fileSize        Int
  mimeType        String?
  chunkCount      Int      @default(0)
  status          String   @default("pending")  // pending | processing | ready | failed
  error           String?
  metadata        Json?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  knowledgeBase   KnowledgeBase @relation(fields: [knowledgeBaseId], references: [id])

  @@index([knowledgeBaseId])
  @@index([status])
  @@map("knowledge_documents")
}
```

**embeddings 表（raw SQL，与 Agent 私有记忆共享）：**

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE embeddings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id TEXT,                            -- Agent 私有记忆用
  knowledge_base_id TEXT,                   -- 知识库用
  source_type TEXT NOT NULL,                -- 'conversation' | 'knowledge'
  source_id TEXT,                           -- 文档 ID / session ID
  chunk_index INT DEFAULT 0,
  content TEXT NOT NULL,
  embedding vector(768),                    -- 维度取决于 embedding 模型
  metadata JSONB,
  content_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX ON embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX ON embeddings USING gin(content_tsv);
CREATE INDEX ON embeddings (source_type);
CREATE INDEX ON embeddings (knowledge_base_id);
CREATE INDEX ON embeddings (agent_id);
```

### 涉及改动

| 模块 | 文件 | 改动 |
|------|------|------|
| 数据模型 | `prisma/schema.prisma` | 新增 KnowledgeBase、KnowledgeDocument |
| 数据模型 | SQL migration | embeddings 表（含 tsvector 全文检索列） |
| 服务层 | `src/services/knowledge.service.ts` | **新建**，KB CRUD + 文档管理 |
| 文档分块 | `src/embedding/chunker.ts` | **新建** |
| 异步任务 | `src/queue/knowledge.queue.ts` | **新建** |
| Worker | `src/worker/knowledge.worker.ts` | **新建**，解析→分块→embedding→入库 |
| **内置工具** | `src/executors/builtin/search_knowledge_base.ts` | **新建** |
| 混合检索 | `src/embedding/vector-store.ts` | 扩展 hybridSearch 方法 |
| API 路由 | `src/api/routes/knowledge.ts` | **新建**，KB 管理 + 文档上传 |
| 注册路由 | `src/app.ts` | 注册 knowledgeRoutes |
| Agent 配置 | `src/models/agent.types.ts` | capabilities 加 `allowedKnowledgeBases` |
| 前端页面 | `frontend/src/pages/KnowledgePage.tsx` | **新建** |
| 前端导航 | 路由 + 菜单 | 加知识库入口 |
| 前端 Agent 设置 | AgentPage | 加知识库选择 |

### 关键代码

**内置工具定义：**

```typescript
// builtin/search_knowledge_base.ts
export const definition = {
  id: 'search_knowledge_base',
  name: 'search_knowledge_base',
  description: '在知识库中检索相关信息。当用户的问题可能需要参考文档、规范或历史资料时使用。',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: '检索关键词或问题' },
      knowledgeBaseId: { type: 'string', description: '指定知识库 ID（可选）' },
      topK: { type: 'number', description: '返回结果数量，默认 5' },
    },
    required: ['query'],
  },
};

export async function execute(input, context) {
  const { query, knowledgeBaseId, topK = 5 } = input;

  const allowedKBs = context.agentConfig.allowedKnowledgeBases || [];
  const targetKBs = knowledgeBaseId
    ? [knowledgeBaseId].filter(id => allowedKBs.includes(id))
    : allowedKBs;

  if (targetKBs.length === 0) {
    return { results: [], message: '没有可用的知识库' };
  }

  const queryVector = await embeddingService.embed([query]);
  const results = await vectorStore.hybridSearch({
    embedding: queryVector[0],
    query,
    knowledgeBaseIds: targetKBs,
    topK,
  });

  return {
    results: results.map(r => ({
      content: r.content,
      source: r.metadata?.filename,
      similarity: r.rrf_score,
    })),
  };
}
```

**混合检索 SQL（RRF 融合）：**

```typescript
// vector-store.ts
async hybridSearch({
  embedding, query, knowledgeBaseIds, topK = 5, threshold = 0.5,
  vectorWeight = 0.6, textWeight = 0.4,
}) {
  const vectorStr = `[${embedding.join(',')}]`;
  return prisma.$queryRawUnsafe(`
    WITH vector_results AS (
      SELECT id, content, metadata,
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
      SELECT id, content, metadata,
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
      COALESCE($5::float / (60 + v.vec_rank), 0) +
      COALESCE($6::float / (60 + t.text_rank), 0) as rrf_score
    FROM vector_results v
    FULL OUTER JOIN text_results t ON v.id = t.id
    ORDER BY rrf_score DESC
    LIMIT $7
  `, vectorStr, knowledgeBaseIds, threshold, query,
     vectorWeight, textWeight, topK);
}
```

**文档处理 Worker：**

```typescript
// knowledge.worker.ts
async function processDocument(job: Job) {
  const { documentId, knowledgeBaseId } = job.data;

  const doc = await knowledgeService.getDocument(documentId);
  await knowledgeService.updateDocumentStatus(documentId, 'processing');

  // 1. 解析内容（复用已有的 document_parser）
  const text = await documentParser.parse(doc.filepath);

  // 2. 分块
  const chunks = chunker.chunkText(text, { chunkSize: 512, overlap: 64 });

  // 3. 批量 embedding（每批 20 条）
  for (let i = 0; i < chunks.length; i += 20) {
    const batch = chunks.slice(i, i + 20);
    const vectors = await embeddingService.embed(batch);

    await vectorStore.insertBatch(batch.map((content, j) => ({
      sourceType: 'knowledge',
      sourceId: documentId,
      knowledgeBaseId,
      chunkIndex: i + j,
      content,
      embedding: vectors[j],
      metadata: { filename: doc.filename, chunkTotal: chunks.length },
    })));
  }

  // 4. 更新状态
  await knowledgeService.updateDocumentStatus(documentId, 'ready', {
    chunkCount: chunks.length,
  });
}
```

**Skill step 中使用：**

```json
{
  "type": "tool_call",
  "tool": "search_knowledge_base",
  "input": {
    "query": "${variables.question}",
    "knowledgeBaseId": "kb_001"
  }
}
```

无需新增步骤类型，`tool_call` 天然支持。

### 前端管理页面

KnowledgePage 功能：
- 知识库列表（创建/编辑/删除）
- 点击进入知识库详情：文档列表（上传/删除）、每个文档展示状态（pending/processing/ready/failed）和分块数
- 检索测试面板：输入 query → 展示检索结果 + 相似度分数
- Agent 设置页加知识库多选器（allowedKnowledgeBases）

### 工作量：~1000-1200 行（含前端页面）

---

## 4. Skill Human-in-the-Loop

### 定位

在 Skill 工作流的步骤之间加入人工审批断点。执行到断点时暂停，推送中间结果给前端，等待人确认/修改后继续。

### 设计方案

**步骤定义加 `waitForApproval` 字段：**

```json
{
  "type": "llm_call",
  "waitForApproval": true,
  "approvalPrompt": "请确认以下内容是否需要修改"
}
```

**执行引擎遇到断点时暂停，把状态存 DB：**

```typescript
// skill.executor.ts - execute 方法中
for (const step of sortedSteps) {
  const result = await stepExecutor.execute(step, context, onProgress);
  stepResults.push(result);

  if (step.waitForApproval && result.status === 'completed') {
    // 存当前执行状态到 DB
    const executionState = {
      skillId,
      workflowId: targetWorkflowId,
      currentStepIndex: sortedSteps.indexOf(step),
      context: { variables: context.variables, outputFields: context.outputFields },
      stepResults,
    };
    const executionId = await this.saveExecutionState(executionState);

    this.emitProgress(onProgress, {
      type: 'waiting_for_approval',
      timestamp: Date.now(),
      data: {
        executionId,
        stepName: step.name,
        stepOutput: result.output,
        approvalPrompt: step.approvalPrompt,
      },
    });

    return {
      success: true,
      status: 'paused',
      executionId,
      output: result.output,
      duration: Date.now() - startTime,
      steps: stepResults,
      workflowId: targetWorkflowId,
    };
  }

  if (result.status === 'failed' && step.onError !== 'continue') {
    success = false;
    break;
  }
}
```

**新增 Resume API：**

```typescript
// src/api/routes/skill.ts
app.post('/api/skills/executions/:executionId/resume', async (request, reply) => {
  const { executionId } = request.params;
  const { approved, modifiedVariables } = request.body;

  if (!approved) {
    await skillExecutor.cancelExecution(executionId);
    return reply.send({ status: 'cancelled' });
  }

  // 从 DB 恢复状态，合并修改的 variables，从下一个 step 继续执行
  const result = await skillExecutor.resumeExecution(executionId, modifiedVariables);
  return reply.send(result);
});
```

### 涉及改动

| 模块 | 文件 | 改动 |
|------|------|------|
| 模型定义 | `src/models/skill.types.ts` | Step 类型加 `waitForApproval`、`approvalPrompt` |
| 执行引擎 | `src/executors/skill/skill.executor.ts` | 暂停逻辑 + 状态持久化 + resumeExecution |
| API | `src/api/routes/skill.ts` | 新增 resume 端点 |
| 前端 | 对话/执行界面 | 审批 UI（确认/修改/终止按钮 + 变量编辑器） |

### 工作量：~200-300 行

---

## 5. Agent 任务分派（Delegate）

### 定位

主 Agent 将子任务分派给专业子 Agent 执行。利用已有的 ReAct 循环（chatStream 的 tool calling 多轮循环），无需新的编排引擎。

### 设计方案

实现为内置工具 `delegate_to_agent`，和 `calculator`、`http_request` 一样注册。主 Agent 的 LLM 通过 ReAct 循环自行决定何时分派、分派给谁。

### 关键代码

```typescript
// src/executors/builtin/delegate.ts
import { chatService } from '../../services/chat.service.js';
import { agentService } from '../../services/agent.service.js';

export const definition = {
  id: 'delegate_to_agent',
  name: 'delegate_to_agent',
  description: '将子任务分派给指定的 Agent 执行。适用于当前任务需要其他专业 Agent 协助的场景。',
  inputSchema: {
    type: 'object',
    properties: {
      agentName: { type: 'string', description: '目标 Agent 的名称' },
      task: { type: 'string', description: '要分派的具体任务描述' },
    },
    required: ['agentName', 'task'],
  },
};

export async function execute(input: {
  agentName: string;
  task: string;
}): Promise<Record<string, unknown>> {
  const agents = await agentService.list({});
  const target = agents.items.find(a => a.name === input.agentName);

  if (!target) {
    return { error: `Agent "${input.agentName}" not found` };
  }

  const result = await chatService.chat(target.id, {
    message: input.task,
  });

  return {
    agentName: input.agentName,
    response: result.content,
    usage: result.usage,
  };
}
```

**并行分派（可选扩展）：**

```typescript
// delegate_parallel.ts
export async function execute(input: {
  tasks: Array<{ agentName: string; task: string }>;
}) {
  const results = await Promise.all(
    input.tasks.map(async (t) => {
      const agents = await agentService.list({});
      const target = agents.items.find(a => a.name === t.agentName);
      if (!target) return { agentName: t.agentName, error: 'Not found' };

      const result = await chatService.chat(target.id, { message: t.task });
      return { agentName: t.agentName, response: result.content };
    })
  );
  return { results };
}
```

**使用方式：** 给主 Agent 的 `allowedTools` 加上 `delegate_to_agent`，system prompt 中列出可用的子 Agent。

### 涉及改动

| 模块 | 文件 | 改动 |
|------|------|------|
| 内置工具 | `src/executors/builtin/delegate.ts` | **新建** |
| 工具注册 | `src/executors/builtin/index.ts` | 注册 delegate 工具 |

### 工作量：~50-80 行，无需新数据模型，无需改前端

---

## 6. WebSocket 双向通信

### 现状

- 前端已有完整的 WebSocket 客户端（`frontend/src/api/websocket.ts`），支持重连、心跳、消息队列
- 后端没有 WebSocket server（`package.json` 中无 `@fastify/websocket`）
- 当前用 SSE 做流式推送（单向：服务端→客户端）
- 后端的 WebSocket 仅用于飞书连接器（作为客户端连飞书服务器）

### 什么时候需要

当实现 Human-in-the-Loop（方案 4）时，需要双向通信：
- 服务端推送：步骤进度、审批请求
- 客户端发送：审批结果、变量修改、取消执行

### 实现方案

```bash
npm install @fastify/websocket
```

```typescript
// src/api/websocket/index.ts
import websocket from '@fastify/websocket';

export async function registerWebSocket(app: FastifyInstance) {
  await app.register(websocket);

  app.get('/ws', { websocket: true }, (socket, req) => {
    // 注册 socket 到连接池
    connectionManager.add(socket, req);

    socket.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      switch (msg.type) {
        case 'approve_step':
          handleStepApproval(msg.payload);
          break;
        case 'cancel_execution':
          handleCancelExecution(msg.payload);
          break;
        case 'ping':
          socket.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    });

    socket.on('close', () => {
      connectionManager.remove(socket);
    });
  });
}

// 供 skill executor 调用，推送给前端
export function pushToClient(event: ExecutionEvent) {
  connectionManager.broadcast(JSON.stringify(event));
}
```

### 涉及改动

| 模块 | 文件 | 改动 |
|------|------|------|
| 依赖 | `package.json` | 添加 `@fastify/websocket` |
| WS 服务 | `src/api/websocket/index.ts` | **新建** |
| 连接管理 | `src/api/websocket/connection-manager.ts` | **新建** |
| 注册 | `src/app.ts` | 注册 WebSocket 路由 |
| 前端 | `frontend/src/api/websocket.ts` | 已有，只需确认 URL 配置 |

### 工作量：~200 行

### 注意

如果 Human-in-the-Loop 场景不急，可以先用 HTTP 轮询（前端定时 GET 执行状态 + POST resume）实现 MVP，后续再切换到 WebSocket。

---

## 7. Skill Loop 步骤

### 定位

在 Skill 工作流中支持循环执行子步骤，每轮输出可作为下轮输入（迭代型）或追加（累积型）。

### 评估结论

经讨论，loop 在当前场景中优先级不高。原因：
- 当前线性执行 + 分支判断已足够覆盖大部分业务流程
- 迭代优化场景（如内容打磨）更适合用 human-in-the-loop（人工审阅比自动循环更可靠）
- 如需循环采集数据，可通过 Python 工具内部实现

### 保留方案（低优先级）

如后续需要，实现方式如下：

```typescript
// step.executor.ts - 新增 case
case 'loop':
  const { maxIterations = 5, exitCondition } = step.config;
  let iteration = 0;
  while (iteration < maxIterations) {
    for (const subStep of step.steps) {
      await this.execute(subStep, context, onProgress);
    }
    if (exitCondition && this.evaluateCondition(exitCondition, context.variables)) {
      break;
    }
    iteration++;
  }
  break;
```

### 工作量：~100-150 行（含 workflow parser 支持）

---

## 8. 实施优先级

```
Phase 1: 全局记忆                      ✅ 已完成
    ↓
Phase 2: Embedding 基础设施 + pgvector  ✅ 已完成
    ↓
Phase 3a: Agent 私有记忆               ✅ 已完成
Phase 3b: 知识库                       ✅ 已完成
    ↓
Phase 4: Agent Delegate                ✅ 已完成
    ↓
Phase 5: Human-in-the-Loop + WebSocket  📋 待实施（等现有功能调试完备）
    ↓
Phase 6: Loop 步骤（按需）              📋 低优先级
```

### 已实施的文件清单

**Phase 0 - 安全加固**
- `.gitignore`（新建）
- `backend/src/config/database.ts`、`backend/src/app.ts`、`backend/src/api/routes/file.ts` 等（安全修复）
- `backend/Dockerfile`、`backend/docker-compose.yml`（Docker 安全）
- `backend/prisma/schema.prisma`（索引和唯一约束）

**Phase 1 - 全局记忆**
- `backend/prisma/schema.prisma` — GlobalMemory 模型
- `backend/src/services/global-memory.service.ts`（新建）
- `backend/src/api/routes/global-memory.ts`（新建）
- `backend/src/services/chat.service.ts` — 注入逻辑
- `frontend/src/api/endpoints/globalMemory.ts`（新建）
- `frontend/src/components/settings/GlobalMemoryPanel.tsx`（新建）
- `frontend/src/pages/SettingsPage.tsx` — 全局记忆 tab

**Phase 2 - Embedding 基础设施**
- `backend/src/embedding/types.ts`（新建）
- `backend/src/embedding/embedding.service.ts`（新建）
- `backend/src/embedding/providers/ollama.embedding.ts`（新建）
- `backend/src/embedding/providers/openai.embedding.ts`（新建）
- `backend/src/embedding/vector-store.ts`（新建）
- `backend/src/embedding/chunker.ts`（新建）
- `backend/src/embedding/summarizer.ts`（新建）
- `backend/src/embedding/index.ts`（新建）
- `backend/prisma/sql/001_create_embeddings.sql`（新建）

**Phase 3a - Agent 私有记忆**
- `backend/src/models/agent.types.ts` — longTerm 配置、allowedKnowledgeBases
- `backend/src/queue/memory.queue.ts`（新建）
- `backend/src/worker/memory.worker.ts`（新建）
- `backend/src/services/chat.service.ts` — 检索注入 + 异步触发
- `frontend/src/pages/AgentPage.tsx` — 长期记忆设置 UI

**Phase 3b - 知识库**
- `backend/prisma/schema.prisma` — KnowledgeBase、KnowledgeDocument 模型
- `backend/src/services/knowledge.service.ts`（新建）
- `backend/src/api/routes/knowledge.ts`（新建）
- `backend/src/queue/knowledge.queue.ts`（新建）
- `backend/src/worker/knowledge.worker.ts`（新建，支持 PDF/Word 通过 document_parser）
- `backend/src/executors/builtin/search_knowledge_base.ts`（新建）
- `backend/src/executors/builtin/index.ts` — 注册 search_knowledge_base
- `frontend/src/api/endpoints/knowledge.ts`（新建）
- `frontend/src/pages/KnowledgePage.tsx`（新建，含文档状态轮询）
- `frontend/src/App.tsx` — /knowledge 路由
- `frontend/src/components/layout/Sidebar.tsx` — 知识库菜单项
- `frontend/src/pages/AgentPage.tsx` — 知识库动态选择器

**Phase 4 - Agent Delegate**
- `backend/src/executors/builtin/delegate.ts`（新建）
- `backend/src/executors/builtin/index.ts` — 注册 delegate_to_agent、delegate_parallel
