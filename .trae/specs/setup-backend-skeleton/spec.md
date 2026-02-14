# Utenon 项目骨架搭建 Spec

## Why
搭建 Utenon 后端项目的基础骨架，为后续 Agent 集群功能开发提供稳定可靠的项目基础架构。

## What Changes
- 创建 backend 目录及完整项目结构
- 配置 TypeScript 开发环境（ES2022 + NodeNext + 路径别名）
- 配置 ESLint + Prettier 代码规范
- 创建 Docker 开发环境（PostgreSQL + Redis，不包含 Ollama）
- 初始化 Prisma ORM 及数据模型
- 创建 Fastify 应用基础框架
- 配置健康检查接口

## Impact
- Affected specs: 无（新建项目）
- Affected code: 创建全新的 backend 项目结构

## ADDED Requirements

### Requirement: 项目结构
系统 SHALL 创建以下目录结构：
```
backend/
├── src/
│   ├── index.ts
│   ├── app.ts
│   ├── config/
│   ├── api/
│   │   ├── routes/
│   │   ├── websocket/
│   │   └── middleware/
│   ├── services/
│   ├── llm/
│   │   └── providers/
│   ├── executors/
│   ├── connectors/
│   ├── models/
│   └── utils/
├── scripts/
│   ├── python/
│   └── javascript/
├── prisma/
├── package.json
├── tsconfig.json
├── Dockerfile
└── docker-compose.yml
```

#### Scenario: 项目结构创建成功
- **WHEN** 执行项目骨架搭建
- **THEN** 所有目录和基础文件创建完成

### Requirement: TypeScript 配置
系统 SHALL 配置 TypeScript 环境：
- 目标: ES2022
- 模块: NodeNext
- 路径别名: @/* 映射到 src/*
- 严格模式启用

#### Scenario: TypeScript 编译成功
- **WHEN** 执行 TypeScript 编译
- **THEN** 无类型错误，输出到 dist 目录

### Requirement: Docker 环境
系统 SHALL 提供 Docker 开发环境：
- PostgreSQL 15-alpine
- Redis 7-alpine
- Node.js 20 应用容器
- **不包含** Ollama（使用本地已有服务）

#### Scenario: Docker 容器启动成功
- **WHEN** 执行 docker-compose up
- **THEN** 所有服务正常启动，健康检查通过

### Requirement: 数据库模型
系统 SHALL 创建以下 Prisma 数据模型：
- Agent（Agent 实例配置）
- Skill（技能包定义）
- Tool（工具定义）
- Session（会话）
- Message（消息）
- Execution（执行记录）

#### Scenario: 数据库迁移成功
- **WHEN** 执行 Prisma 迁移
- **THEN** 所有表创建成功，关系正确

### Requirement: Fastify 应用
系统 SHALL 创建 Fastify 应用：
- 配置 CORS 插件
- 配置日志插件
- 创建健康检查接口 GET /health

#### Scenario: 服务启动成功
- **WHEN** 启动 Fastify 服务
- **THEN** 服务监听 3000 端口，健康检查返回 200

### Requirement: 环境配置
系统 SHALL 提供环境配置：
- .env.example 模板文件
- .nvmrc Node.js 版本文件
- 数据库连接配置
- Redis 连接配置
- Ollama 本地服务地址配置

#### Scenario: 环境配置正确
- **WHEN** 复制 .env.example 为 .env 并填写配置
- **THEN** 应用能正确连接数据库和 Redis
