# Utenon 项目启动说明

## 一、项目简介

**Utenon** 是一个 Agent 集群系统，支持多类型 Agent（Chat/Tool/Skill）、多模型 LLM 接入、工具执行和技能编排。系统采用前后端分离架构，提供完整的 Web 管理界面和 API 接口。

### 核心功能

- **Agent 管理**：支持 Chat、Tool、Skill 三种类型的 Agent
- **LLM 多模型支持**：OpenAI、Anthropic、Ollama、硅基流动、智谱等
- **工具系统**：内置 9 种工具，支持 Python/Plugin 扩展
- **技能编排**：Workflow 可视化编辑，支持多步骤任务编排
- **对话系统**：支持流式输出、文件上传、多轮对话
- **任务队列**：支持异步任务处理，多 Agent 并行执行

### 技术栈概览

| 层级 | 技术 |
|------|------|
| 前端 | React 19 + TypeScript + Ant Design 6.x + Vite |
| 后端 | Node.js 20 + Fastify 5.x + TypeScript |
| 数据库 | PostgreSQL 15+ (Prisma ORM) |
| 缓存 | Redis 7+ |
| 部署 | Docker + Docker Compose |

---

## 二、环境要求

### 2.1 操作系统

- macOS 10.15+
- Windows 10/11 (WSL2)
- Linux (Ubuntu 20.04+ / CentOS 8+)

### 2.2 软件依赖

| 软件 | 版本要求 | 说明 |
|------|----------|------|
| **Node.js** | 20.x+ | JavaScript 运行时 |
| **pnpm** | 8.x+ | 包管理器（推荐） |
| **PostgreSQL** | 15+ | 关系型数据库 |
| **Redis** | 7+ | 缓存数据库 |
| **Python** | 3.9+ | 可选，用于 Python 工具执行 |
| **Docker** | 24+ | 可选，容器化部署 |

### 2.3 端口要求

| 服务 | 端口 | 说明 |
|------|------|------|
| 后端服务 | 3000 | Fastify API 服务 |
| 前端服务 | 5173 | Vite 开发服务器 |
| PostgreSQL | 5432 | 数据库服务 |
| Redis | 6379 | 缓存服务 |
| Ollama | 11434 | 本地 LLM 服务（可选） |

---

## 三、快速开始

### 3.1 克隆项目

```bash
git clone <repository-url>
cd Utenon
```

### 3.2 安装依赖

**安装后端依赖：**

```bash
cd backend
npm install
# 或使用 pnpm
pnpm install
```

**安装前端依赖：**

```bash
cd frontend
npm install
# 或使用 pnpm
pnpm install
```

### 3.3 数据库配置

**创建数据库：**

```bash
# 连接 PostgreSQL
psql -U postgres

# 创建数据库
CREATE DATABASE utenon;

# 退出
\q
```

**执行 Prisma 迁移：**

```bash
cd backend

# 生成 Prisma Client
npx prisma generate

# 执行数据库迁移
npx prisma db push

# 可选：打开 Prisma Studio 查看数据
npx prisma studio
```

### 3.4 环境变量配置

**后端环境变量（backend/.env）：**

```env
# 数据库连接
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/utenon

# Redis 连接（可选）
REDIS_URL=redis://localhost:6379

# 服务配置
PORT=3000
NODE_ENV=development

# Ollama 配置（可选）
OLLAMA_BASE_URL=http://localhost:11434
```

**前端环境变量（frontend/.env）：**

```env
# API 地址
VITE_API_BASE_URL=http://localhost:3000

# WebSocket 地址
VITE_WS_URL=ws://localhost:3000
```

### 3.5 启动服务

**启动后端服务：**

```bash
cd backend
npm run dev
# 或
pnpm dev
```

后端服务将在 http://localhost:3000 启动。

**启动前端服务：**

```bash
cd frontend
npm run dev
# 或
pnpm dev
```

前端服务将在 http://localhost:5173 启动。

---

## 四、Docker 部署方式

### 4.1 Docker Compose 配置说明

项目根目录下的 `backend/docker-compose.yml` 配置了以下服务：

| 服务 | 镜像 | 说明 |
|------|------|------|
| app | node:20-alpine | 后端应用服务 |
| postgres | postgres:15-alpine | PostgreSQL 数据库 |
| redis | redis:7-alpine | Redis 缓存 |

### 4.2 一键启动命令

```bash
cd backend

# 启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f app
```

### 4.3 服务访问地址

| 服务 | 地址 |
|------|------|
| 后端 API | http://localhost:3000 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

**首次启动后需执行数据库迁移：**

```bash
# 进入容器执行迁移
docker-compose exec app npx prisma db push
```

---

## 五、配置详解

### 5.1 后端配置项

| 配置项 | 环境变量 | 默认值 | 说明 |
|--------|----------|--------|------|
| 服务端口 | PORT | 3000 | API 服务端口 |
| 运行环境 | NODE_ENV | development | development/production |
| 数据库连接 | DATABASE_URL | - | PostgreSQL 连接字符串 |
| Redis 连接 | REDIS_URL | - | Redis 连接字符串 |
| Redis 主机 | REDIS_HOST | localhost | Redis 主机地址 |
| Redis 端口 | REDIS_PORT | 6379 | Redis 端口 |
| 启用 Worker | ENABLE_WORKER | true | 是否启动任务处理器 |
| Worker 并发数 | WORKER_CONCURRENCY | 1 | Worker 并发处理任务数 |
| Ollama 地址 | OLLAMA_BASE_URL | http://localhost:11434 | Ollama 服务地址 |

### 5.2 前端配置项

| 配置项 | 环境变量 | 默认值 | 说明 |
|--------|----------|--------|------|
| API 地址 | VITE_API_BASE_URL | http://localhost:3000 | 后端 API 地址 |
| WebSocket 地址 | VITE_WS_URL | ws://localhost:3000 | WebSocket 连接地址 |

### 5.3 LLM Provider 配置

LLM 服务提供商通过 Web 界面配置，支持以下类型：

| 类型 | 说明 | 配置要求 |
|------|------|----------|
| OpenAI | GPT 系列模型 | API Key |
| Anthropic | Claude 系列模型 | API Key |
| Ollama | 本地模型 | Base URL |
| 硅基流动 | 国内模型平台 | API Key |
| 智谱 | GLM 系列模型 | API Key |
| Azure | Azure OpenAI | API Key + Base URL |
| 自定义 | 兼容 OpenAI API | API Key + Base URL |

---

## 六、开发命令速查

### 6.1 后端命令

```bash
# 开发模式（热重载）
npm run dev

# 构建生产版本
npm run build

# 启动生产服务
npm run start

# 代码检查
npm run lint

# 代码格式化
npm run format

# Prisma Studio
npm run studio
```

### 6.2 前端命令

```bash
# 开发模式
npm run dev

# 构建生产版本
npm run build

# 预览生产构建
npm run preview

# 代码检查
npm run lint
```

### 6.3 数据库命令

```bash
# 生成 Prisma Client
npx prisma generate

# 推送数据库变更（开发环境）
npx prisma db push

# 创建迁移（生产环境）
npx prisma migrate dev --name <migration-name>

# 重置数据库
npx prisma migrate reset

# 打开 Prisma Studio
npx prisma studio
```

### 6.4 Worker 启动与管理

**启动方式：**

```bash
# 方式一：与 API 一起启动（开发环境推荐）
npm run dev                          # 默认启动（Worker 自动启动）
ENABLE_WORKER=false npm run dev      # 禁用 Worker，只启动 API
WORKER_CONCURRENCY=2 npm run dev     # 设置 Worker 并发数

# 方式二：独立启动 Worker
npm run worker:dev                   # 开发环境（热重载）
npm run worker:start                 # 生产环境
```

**任务查询命令：**

```bash
# 查询指定任务状态
curl http://localhost:3000/api/tasks/<taskId>

# 查询 Agent 任务统计
curl http://localhost:3000/api/agents/<agentId>/tasks/stats
```

**脚本查询队列状态：**

```bash
# 查看所有任务状态
cd backend && npx tsx scripts/check-all-tasks.ts

# 查看最近完成的飞书消息任务
cd backend && npx tsx scripts/check-completed-feishu.ts

# 清理积压任务
cd backend && npx tsx scripts/cleanup-tasks.ts
```

**Redis 队列查询：**

```bash
redis-cli
LLEN bull:tasks:wait      # 查看等待队列任务数
LLEN bull:tasks:active    # 查看活跃任务数
LLEN bull:tasks:completed # 查看已完成任务数
LLEN bull:tasks:failed    # 查看失败任务数
```

---

## 七、常见问题 FAQ

### Q1: 数据库连接失败

**错误信息：** `Can't reach database server at localhost:5432`

**解决方案：**
1. 确认 PostgreSQL 服务已启动
2. 检查 `DATABASE_URL` 配置是否正确
3. 确认数据库 `utenon` 已创建
4. 检查防火墙是否阻止 5432 端口

```bash
# macOS 检查 PostgreSQL 状态
brew services list | grep postgresql

# 启动 PostgreSQL
brew services start postgresql@15
```

### Q2: 端口被占用

**错误信息：** `Port 3000 is already in use`

**解决方案：**

```bash
# 查找占用端口的进程
lsof -i :3000

# 终止进程
kill -9 <PID>

# 或修改端口
PORT=3001 npm run dev
```

### Q3: 依赖安装失败

**错误信息：** `npm ERR! ERESOLVE unable to resolve dependency tree`

**解决方案：**

```bash
# 清除缓存
npm cache clean --force

# 删除 node_modules
rm -rf node_modules package-lock.json

# 重新安装
npm install --legacy-peer-deps

# 或使用 pnpm
pnpm install
```

### Q4: Prisma Client 未生成

**错误信息：** `Cannot find module '@prisma/client'`

**解决方案：**

```bash
# 生成 Prisma Client
npx prisma generate

# 如果仍失败，重新安装
npm install @prisma/client
```

### Q5: 前端无法连接后端 API

**错误信息：** `Network Error` 或 `CORS Error`

**解决方案：**
1. 确认后端服务已启动
2. 检查 `VITE_API_BASE_URL` 配置
3. 确认后端 CORS 配置正确

后端已配置 CORS，允许前端开发服务器访问。

### Q6: Ollama 连接失败

**错误信息：** `Failed to connect to Ollama`

**解决方案：**

```bash
# 检查 Ollama 服务状态
curl http://localhost:11434/api/version

# 启动 Ollama
ollama serve

# 拉取模型
ollama pull llama3.2
```

---

## 八、项目目录结构

```
Utenon/
├── backend/                    # 后端项目
│   ├── src/
│   │   ├── api/               # API 路由
│   │   │   ├── routes/        # REST API 路由
│   │   │   ├── websocket/     # WebSocket 处理
│   │   │   └── middleware/    # 中间件
│   │   ├── services/          # 业务服务
│   │   ├── llm/               # LLM 服务层
│   │   │   └── providers/     # 各模型提供商
│   │   ├── executors/         # 工具执行器
│   │   │   ├── builtin/       # 内置工具实现
│   │   │   └── skill/         # Skill 执行器
│   │   ├── queue/             # 任务队列模块
│   │   ├── worker/            # Worker 任务处理器
│   │   ├── connectors/        # 外部连接器（飞书等）
│   │   ├── models/            # 类型定义
│   │   ├── config/            # 配置文件
│   │   └── utils/             # 工具函数
│   ├── prisma/
│   │   └── schema.prisma      # 数据库模型
│   ├── scripts/               # 脚本工具
│   │   ├── python/            # Python 脚本
│   │   └── worker.ts          # Worker 启动脚本
│   ├── docker-compose.yml     # Docker 编排
│   ├── Dockerfile             # Docker 镜像
│   └── package.json
│
├── frontend/                   # 前端项目
│   ├── src/
│   │   ├── pages/             # 页面组件
│   │   ├── components/        # UI 组件
│   │   │   ├── chat/          # 聊天组件
│   │   │   ├── execution/     # 执行组件
│   │   │   ├── workflow/      # 工作流组件
│   │   │   └── ui/            # 基础 UI 组件
│   │   ├── api/               # API 调用
│   │   ├── stores/            # 状态管理
│   │   ├── types/             # 类型定义
│   │   └── styles/            # 样式文件
│   ├── vite.config.ts         # Vite 配置
│   └── package.json
│
└── docs/                       # 文档目录
    ├── agent_cluster_architecture.md
    ├── project_features.md    # 功能说明文档
    ├── tech_stack.md
    └── project_startup.md     # 本文档
```

---

## 九、下一步

1. **配置 LLM 服务**：访问 http://localhost:5173/settings 添加 LLM 服务提供商
2. **创建 Agent**：在 Agent 管理页面创建您的第一个 Agent
3. **开始对话**：选择 Agent 开始对话测试
4. **创建工具**：使用工具创建助手创建自定义工具
5. **编排技能**：创建 Skill 实现复杂任务编排

更多功能说明请参考 [项目功能说明文档](./project_features.md)。
