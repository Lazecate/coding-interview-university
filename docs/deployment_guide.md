# feature/memory-knowledge-delegate 部署指南

本文档说明如何在已运行 utenon 旧版本的 Docker 机器上，拉取并部署此分支的新功能。

## 分支包含内容

| Commit | 内容 |
|--------|------|
| `771e548` | Phase 0 — 安全加固（helmet、rate-limit、输入校验、路径遍历修复等） |
| `4285f56` | Phase 1-4 — 全局记忆、Embedding/RAG、知识库、Agent 委托 |
| `37c4c47` | 修复 memory/knowledge worker 启动遗漏 |

## 前置条件

- 已有运行中的 utenon Docker 环境（PostgreSQL + Redis + app）
- 宿主机有 Ollama（如果使用 Ollama 作为 embedding provider）
- Git 已配置可拉取 GitHub 仓库

## 部署步骤

### 1. 保存当前改动（如有）

```bash
cd /path/to/utenon
git stash        # 保存未提交的改动，防止冲突
```

### 2. 拉取分支

```bash
git fetch origin
git checkout feature/memory-knowledge-delegate
```

### 3. 修改 PostgreSQL 镜像以支持 pgvector

编辑 `backend/docker-compose.yml`，将 postgres 镜像替换：

```yaml
# 改前
image: postgres:15-alpine

# 改后
image: pgvector/pgvector:pg15
```

> pgvector 镜像基于官方 postgres，只是预装了 vector 扩展，完全兼容。

### 4. 配置环境变量

```bash
cp backend/.env.example backend/.env
```

编辑 `backend/.env`，关键配置项：

```env
# 数据库（与 docker-compose 中一致）
DATABASE_URL=postgresql://postgres:postgres@postgres:5432/utenon

# Redis
REDIS_URL=redis://redis:6379

# Embedding 配置（二选一）
# 方案 A：Ollama（本地免费）
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=nomic-embed-text
EMBEDDING_DIMENSIONS=768
OLLAMA_BASE_URL=http://host.docker.internal:11434

# 方案 B：OpenAI
# EMBEDDING_PROVIDER=openai
# EMBEDDING_MODEL=text-embedding-3-small
# EMBEDDING_DIMENSIONS=768
# EMBEDDING_API_KEY=sk-xxx

# Worker
ENABLE_WORKER=true
WORKER_CONCURRENCY=1

# LLM API Keys（按需填写）
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
SILICONFLOW_API_KEY=
```

### 5. 启动基础设施

```bash
cd backend
docker compose up -d postgres redis
```

等待 postgres 和 redis 健康检查通过：

```bash
docker compose ps   # 确认 State 为 healthy
```

### 6. 数据库迁移

```bash
# Prisma schema 同步（增量添加新表，不会丢失已有数据）
docker compose exec app npx prisma db push

# 创建 pgvector 向量表和索引
cat prisma/sql/001_create_embeddings.sql | \
  docker compose exec -T postgres psql -U postgres -d utenon
```

验证迁移成功：

```bash
docker compose exec postgres psql -U postgres -d utenon -c "\dt"
# 应该能看到 GlobalMemory, KnowledgeBase, KnowledgeDocument, embeddings 等表

docker compose exec postgres psql -U postgres -d utenon -c "\dx"
# 应该能看到 vector 扩展
```

### 7. 拉取 Embedding 模型（Ollama 方案）

在宿主机上执行：

```bash
ollama pull nomic-embed-text
```

验证：

```bash
curl http://localhost:11434/api/embed -d '{"model":"nomic-embed-text","input":["hello"]}'
# 应返回 768 维向量
```

### 8. 启动全部服务

```bash
docker compose up -d
```

查看日志确认启动正常：

```bash
docker compose logs -f app --tail=50
# 应该能看到:
# 🚀 Server is running on http://0.0.0.0:3000
# 👷 Workers started (main + memory + knowledge)
# [MemoryWorker] Started
# [KnowledgeWorker] Started
```

### 9. 前端（如果独立运行）

```bash
cd frontend
npm install    # 首次或依赖变更后
npm run dev    # 开发模式启动
```

## 功能验证清单

### 全局记忆（Phase 1）

1. 打开前端 → 系统设置 → 全局记忆 tab
2. 创建一条全局记忆（scope=global），内容如 "回复用中文"
3. 跟任意 Agent 对话，确认系统提示词中包含该记忆内容

### 知识库（Phase 3b）

1. 侧边栏 → 知识库
2. 创建知识库，上传一个 .txt 或 .md 文件
3. 等待状态从 "处理中" 变为 "就绪"（自动轮询，约 3 秒刷新）
4. 在检索测试中输入关键词，确认返回相关结果

### Agent 记忆配置（Phase 3a）

1. 打开 Agent 编辑页
2. 开启长期记忆（Long Term Memory）
3. 配置 topK 和 threshold
4. 选择允许访问的知识库

### Agent 委托（Phase 4）

1. 确保有至少 2 个 Agent
2. 在对话中让主 Agent 委托任务给另一个 Agent
3. 工具列表中应出现 `delegate_to_agent` 和 `delegate_parallel`

## 常见问题

### pgvector 扩展创建失败

```
ERROR: could not open extension control file "/usr/share/postgresql/15/extension/vector.control"
```

原因：postgres 镜像未换成 `pgvector/pgvector:pg15`。需要先停掉容器，改镜像后重建：

```bash
docker compose down
# 修改 docker-compose.yml
docker compose up -d postgres
```

> 注意：`docker compose down` 不会删除 volume，数据不会丢失。

### Ollama 连接失败

确认：
- 宿主机 Ollama 正在运行：`curl http://localhost:11434/api/tags`
- docker-compose 中 app 服务有 `extra_hosts: ["host.docker.internal:host-gateway"]`
- `.env` 中 `OLLAMA_BASE_URL=http://host.docker.internal:11434`

### prisma db push 报错

如果出现冲突，可以尝试：

```bash
docker compose exec app npx prisma db push --accept-data-loss
```

> ⚠️ 仅在开发环境使用，会删除与新 schema 冲突的列/表。

### 前端编译报错

确保 frontend 依赖已安装：

```bash
cd frontend && rm -rf node_modules && npm install
```

## 回退方案

如果需要回退到旧版本：

```bash
git checkout main
docker compose down
# 把 docker-compose.yml 中 postgres 镜像改回 postgres:15-alpine（如果改过）
docker compose up -d
```

已有数据中新增的表不会影响旧版本运行。
