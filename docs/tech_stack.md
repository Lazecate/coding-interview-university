# 技术选型文档

> 本文档记录 Agent 集群项目的完整技术选型方案。

---

## 一、选型原则

| 原则 | 说明 |
|------|------|
| **中文优先** | 面向中文环境，文档和社区支持完善 |
| **免费开源** | MIT许可证，可商用，无锁定风险 |
| **成熟稳定** | 社区活跃，生态完善，生产可用 |
| **开发效率** | 快速迭代，降低开发成本 |
| **部署灵活** | 支持本地和云端部署，平滑迁移 |

---

## 二、整体架构

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          整体技术架构                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   前端层                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   React 19 + Ant Design 6.x + TypeScript                            │  │
│   │   - Chatbox / Input Box / Admin UI                                  │  │
│   │   - WebSocket 客户端                                                 │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↕ HTTP/WebSocket                         │
│   后端层                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   Node.js 20 + Fastify + TypeScript                                 │  │
│   │   - REST API / WebSocket Server                                     │  │
│   │   - LLM Service (多模型适配)                                         │  │
│   │   - Skill 编排引擎                                                   │  │
│   │   - Tool 执行器                                                      │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↕                                        │
│   数据层                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   PostgreSQL 15+ (Prisma ORM)  │  Redis 7+                          │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↕                                        │
│   部署层                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   Docker + Docker Compose                                           │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 三、前端技术栈

### 3.1 核心技术

| 类别 | 技术 | 版本 | 说明 |
|------|------|------|------|
| **框架** | React | 19（推荐）/ 18（最低） | 前端UI框架 |
| **语言** | TypeScript | 5.x | 类型安全 |
| **UI组件库** | Ant Design | 6.x | 企业级组件库 |
| **图标** | @ant-design/icons | 最新 | 官方图标库 |
| **状态管理** | Zustand | 最新 | 轻量级状态管理 |
| **服务端状态** | React Query | 最新 | 服务端状态管理 |
| **构建工具** | Vite | 最新 | 快速构建 |

### 3.2 参考链接

| 资源 | 链接 |
|------|------|
| React 官方文档 | https://react.dev |
| Ant Design 官方文档 | https://ant.design |
| Ant Design 6.0 发布公告 | https://github.com/ant-design/ant-design/issues/55805 |
| Zustand | https://github.com/pmndrs/zustand |
| React Query | https://tanstack.com/query |
| Vite | https://vitejs.dev |

### 3.3 版本兼容说明

**Ant Design 6.x 要求**：
- React 最低版本：18
- React 推荐版本：19（获得最佳体验和性能）
- 不再支持 IE 浏览器

**升级优势**：
- 纯 CSS Variables 样式架构，主题切换更轻量
- 全量组件语义化结构，支持更细粒度样式定制
- 启用 React Compiler 优化性能
- 新增瀑布流（Masonry）组件

### 3.4 前端项目结构

```
frontend/
├── src/
│   ├── main.tsx                    # 入口文件
│   ├── App.tsx                     # 根组件
│   ├── api/                        # API调用
│   │   ├── client.ts
│   │   ├── chat.ts
│   │   └── agent.ts
│   ├── components/                 # 组件
│   │   ├── ui/                     # 基础UI组件
│   │   ├── chat/                   # 聊天组件
│   │   ├── execution/              # 执行组件
│   │   └── layout/                 # 布局组件
│   ├── hooks/                      # 自定义Hooks
│   ├── stores/                     # 状态管理
│   ├── services/                   # 服务层
│   ├── types/                      # 类型定义
│   └── styles/                     # 样式文件
├── package.json
├── tsconfig.json
├── vite.config.ts
└── Dockerfile
```

---

## 四、后端技术栈

### 4.1 核心技术

| 类别 | 技术 | 版本 | 说明 |
|------|------|------|------|
| **运行时** | Node.js | 20+ | JavaScript运行时 |
| **语言** | TypeScript | 5.x | 类型安全 |
| **Web框架** | Fastify | 5.x | 高性能Web框架 |
| **数据库** | PostgreSQL | 15+ | 关系型数据库 |
| **ORM** | Prisma | 6.x | 类型安全ORM |
| **缓存** | Redis | 7+ | 内存数据库 |
| **Redis客户端** | ioredis | 最新 | Redis客户端 |

### 4.2 参考链接

| 资源 | 链接 |
|------|------|
| Node.js 官方文档 | https://nodejs.org |
| Fastify 官方文档 | https://fastify.dev |
| PostgreSQL 官方文档 | https://www.postgresql.org/docs |
| Prisma 官方文档 | https://www.prisma.io |
| Redis 官方文档 | https://redis.io |

### 4.3 为什么选择 Fastify

| 对比项 | Fastify | Express |
|--------|---------|---------|
| 性能 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| TypeScript | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| WebSocket | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| 插件系统 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |

**选择理由**：
- 高性能：比 Express 快 2 倍以上
- TypeScript 原生支持
- WebSocket 支持完善
- 插件系统灵活

### 4.4 为什么选择 PostgreSQL + Prisma

**PostgreSQL 优势**：
- JSON/JSONB 原生支持（存储 Agent/Skill/Tool 配置）
- pgvector 向量扩展（RAG 场景）
- 全文搜索能力
- 事务支持完善

**Prisma 优势**：
- 类型安全，自动生成 TypeScript 类型
- 迁移管理自动化
- Prisma Studio 可视化管理
- 文档完善，社区活跃

### 4.5 向量数据库选型

#### 4.5.1 使用场景

| 场景 | 说明 |
|------|------|
| **企业知识库检索** | 文档向量化存储、语义搜索、相似内容推荐 |
| **RAG（检索增强生成）** | 检索相关上下文，增强LLM回答质量 |
| **Skill/Tool 匹配** | 根据用户意图匹配最合适的 Skill 或 Tool |

#### 4.5.2 渐进式方案

**第一阶段：PostgreSQL + pgvector（推荐起步）**

| 优势 | 说明 |
|------|------|
| 无需额外组件 | 复用现有 PostgreSQL |
| 部署简单 | 一行命令启用扩展 |
| 混合查询 | 支持结构化数据 + 向量联合查询 |
| 事务支持 | 完整的 ACID 支持 |
| 运维简单 | 统一的数据库管理 |

**适用条件**：
- 向量数据量 < 100万
- 快速开发迭代
- 中小企业场景

**第二阶段：专用向量库（按需扩展）**

| 数据库 | 特点 | 适用场景 |
|--------|------|----------|
| **Qdrant** | Rust实现、高性能、部署简单 | 中大规模、追求简单部署 |
| **Milvus** | 分布式、十亿级支持、云原生 | 大规模、生产级应用 |

**触发条件**：
- 向量数据量超过100万
- 检索性能成为瓶颈
- 需要更高级的向量索引

#### 4.5.3 pgvector 使用示例

```sql
-- 启用扩展
CREATE EXTENSION IF NOT EXISTS vector;

-- 创建向量表
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content TEXT NOT NULL,
    embedding vector(1536),
    metadata JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

-- 创建向量索引
CREATE INDEX ON documents USING hnsw (embedding vector_cosine_ops);
```

#### 4.5.4 参考链接

| 资源 | 链接 |
|------|------|
| pgvector GitHub | https://github.com/pgvector/pgvector |
| Qdrant 官方文档 | https://qdrant.tech |
| Milvus 官方文档 | https://milvus.io |

### 4.6 后端项目结构

```
backend/
├── src/
│   ├── index.ts                    # 入口文件
│   ├── app.ts                      # Fastify应用
│   ├── config/                     # 配置
│   │   ├── index.ts
│   │   └── database.ts
│   ├── api/                        # API层
│   │   ├── routes/
│   │   │   ├── chat.ts
│   │   │   ├── agent.ts
│   │   │   ├── skill.ts
│   │   │   └── tool.ts
│   │   ├── websocket/
│   │   └── middleware/
│   ├── services/                   # 服务层
│   │   ├── agent.service.ts
│   │   ├── skill.service.ts
│   │   └── tool.service.ts
│   ├── llm/                        # LLM层
│   │   ├── index.ts
│   │   ├── types.ts
│   │   ├── llm.service.ts
│   │   └── providers/
│   │       ├── openai.provider.ts
│   │       ├── anthropic.provider.ts
│   │       ├── ollama.provider.ts
│   │       ├── siliconflow.provider.ts
│   │       ├── zhipu.provider.ts
│   │       └── bailian.provider.ts
│   ├── executors/                  # 脚本执行器
│   │   ├── python.executor.ts
│   │   └── javascript.executor.ts
│   ├── connectors/                 # 企业接入层
│   │   ├── sql.connector.ts
│   │   ├── document.connector.ts
│   │   └── api.connector.ts
│   ├── models/                     # 数据模型
│   └── utils/                      # 工具函数
├── scripts/                        # 脚本工具
│   ├── python/
│   └── javascript/
├── prisma/                         # 数据库
│   └── schema.prisma
├── package.json
├── tsconfig.json
├── Dockerfile
└── docker-compose.yml
```

---

## 五、LLM 多模型支持

### 5.1 支持的模型提供商

| 提供商 | 类型 | 说明 |
|--------|------|------|
| **OpenAI** | 云端 | GPT-4, GPT-4o, GPT-3.5 |
| **Anthropic** | 云端 | Claude 3.5 系列 |
| **Ollama** | 本地 | 开源模型本地部署 |
| **硅基流动** | 云端 | 国内模型平台 |
| **智谱云** | 云端 | GLM 系列模型 |
| **阿里百炼** | 云端 | 通义千问系列 |

### 5.2 统一接口设计

```typescript
interface LLMProvider {
  name: string;
  chat(params: ChatParams): Promise<ChatResponse>;
  chatStream(params: ChatParams): AsyncIterable<StreamChunk>;
  embed?(text: string): Promise<number[]>;
}
```

### 5.3 Agent 模型配置示例

```yaml
AgentModelConfig:
  agent_chat:
    provider: openai
    model: gpt-4o-mini
    temperature: 0.7
    
  agent_tool:
    provider: openai
    model: gpt-4o
    temperature: 0.3
    
  agent_skill:
    provider: anthropic
    model: claude-3-5-sonnet-20241022
    temperature: 0.5
    
  agent_local:
    provider: ollama
    model: llama3.2
    temperature: 0.7
    
  agent_chinese:
    provider: zhipu
    model: glm-4
    temperature: 0.7
```

### 5.4 SDK 选择

**不使用 LangChain 框架**，采用自封装 SDK：

| SDK | 用途 |
|-----|------|
| openai | OpenAI 官方 SDK |
| @anthropic-ai/sdk | Anthropic 官方 SDK |
| ollama | Ollama SDK |
| 自定义适配器 | 国内模型（硅基/智谱/百炼） |

**优势**：
- 轻量化，无框架依赖
- 完全可控，便于调试
- 多模型灵活切换
- 减少抽象层，性能更优

---

## 六、脚本执行器

### 6.1 支持的脚本类型

| 类型 | 执行器 | 用途 |
|------|--------|------|
| **Python** | python3 | 数据处理、AI脚本 |
| **JavaScript** | node | 轻量级工具脚本 |

### 6.2 使用场景

- Tool 层的脚本执行
- 数据处理脚本
- 自定义工具扩展

---

## 七、部署方案

### 7.1 部署架构

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          部署架构                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   本地开发环境                                                               │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   Docker Compose                                                    │  │
│   │   ├── app (Node.js)                                                 │  │
│   │   ├── postgres (PostgreSQL)                                         │  │
│   │   ├── redis (Redis)                                                 │  │
│   │   └── ollama (本地LLM，可选)                                         │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│   云端生产环境                                                               │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   Docker + 云服务                                                   │  │
│   │   ├── app (Node.js 容器)                                            │  │
│   │   ├── PostgreSQL (云数据库服务)                                      │  │
│   │   ├── Redis (云缓存服务)                                            │  │
│   │   └── LLM API (OpenAI/Anthropic/国内模型)                           │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 7.2 Docker Compose 配置

```yaml
version: '3.8'

services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
      target: development
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
      - DATABASE_URL=postgresql://postgres:postgres@postgres:5432/agent_db
      - REDIS_URL=redis://redis:6379
      - OLLAMA_BASE_URL=http://ollama:11434
    volumes:
      - .:/app
      - /app/node_modules
    depends_on:
      - postgres
      - redis
    command: pnpm dev
    
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: agent_db
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
      
  ollama:
    image: ollama/ollama
    ports:
      - "11434:11434"
    volumes:
      - ollama_data:/root/.ollama
    profiles:
      - local-llm

volumes:
  postgres_data:
  redis_data:
  ollama_data:
```

### 7.3 Dockerfile（多阶段构建）

```dockerfile
FROM node:20-alpine AS base
WORKDIR /app
RUN npm install -g pnpm

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS development
COPY --from=deps /app/node_modules ./node_modules
COPY . .
CMD ["pnpm", "dev"]

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM node:20-alpine AS production
WORKDIR /app
RUN npm install -g pnpm
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
ENV NODE_ENV=production
CMD ["node", "dist/index.js"]
```

---

## 八、开发工具

### 8.1 包管理器

| 工具 | 选择 | 说明 |
|------|------|------|
| 包管理器 | pnpm | 快速、节省磁盘空间 |

### 8.2 代码质量

| 工具 | 用途 |
|------|------|
| ESLint | 代码检查 |
| Prettier | 代码格式化 |
| TypeScript | 类型检查 |

### 8.3 数据库工具

| 工具 | 用途 |
|------|------|
| Prisma CLI | 迁移管理 |
| Prisma Studio | 可视化管理 |

---

## 九、技术栈总览

```yaml
TechStack:
  
  # 前端
  frontend:
    framework: React 19
    language: TypeScript
    ui_library: Ant Design 6.x
    state_management: Zustand + React Query
    build_tool: Vite
    
  # 后端
  backend:
    runtime: Node.js 20+
    language: TypeScript
    framework: Fastify
    database: PostgreSQL 15+
    orm: Prisma
    cache: Redis 7+
    
  # 向量检索（渐进式）
  vector:
    phase1: pgvector              # 第一阶段：PostgreSQL扩展
    phase2: Qdrant/Milvus         # 第二阶段：专用向量库（按需）
    
  # LLM
  llm:
    approach: 自封装SDK（无框架）
    providers:
      - openai
      - anthropic
      - ollama
      - 硅基流动
      - 智谱云
      - 阿里百炼
      
  # 脚本执行
  script_executor:
    - python3
    - node
    
  # 部署
  deployment:
    container: Docker
    orchestration: Docker Compose
    local: Docker Compose
    cloud: Docker + 云服务
```

---

## 十、决策总结

| 讨论点 | 决策 | 理由 |
|--------|------|------|
| **前端框架** | React 19 + Ant Design 6.x | 中文支持好、组件丰富、免费开源 |
| **后端框架** | Fastify | 高性能、TypeScript友好、WebSocket支持完善 |
| **数据库** | PostgreSQL + Prisma | JSON支持、向量扩展、类型安全ORM |
| **向量数据库** | pgvector（渐进式） | 复用PostgreSQL、部署简单、中小企业适用 |
| **缓存** | Redis | 高性能、多功能支持 |
| **LLM SDK** | 自封装（无框架） | 轻量、可控、多模型支持 |
| **部署方式** | Docker Compose | 环境一致性、平滑迁移 |
| **架构模式** | 前后端分离 | 灵活部署、独立扩展 |

---

## 十一、更新日志

| 日期 | 内容 |
|------|------|
| 2026-02-13 | 初始版本：完整技术选型方案 |
| 2026-02-13 | 新增：向量数据库选型（pgvector渐进式方案） |
