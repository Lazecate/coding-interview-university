# Checklist

## 项目结构
- [x] backend 目录结构完整创建
- [x] package.json 正确配置（包名 @utenon/backend）
- [x] .nvmrc 文件存在且内容正确（Node.js 20）
- [x] .gitignore 文件存在且配置合理

## TypeScript 配置
- [x] tsconfig.json 配置正确（ES2022 + NodeNext）
- [x] 路径别名 @/* 正确映射到 src/*
- [x] TypeScript 编译无错误
- [x] 类型检查通过

## 代码规范
- [x] ESLint 配置文件存在
- [x] Prettier 配置文件存在
- [x] npm run lint 执行成功
- [x] npm run format 执行成功

## Docker 环境
- [x] Dockerfile 存在且使用多阶段构建
- [x] docker-compose.yml 配置正确
- [x] PostgreSQL 15-alpine 服务配置正确
- [x] Redis 7-alpine 服务配置正确
- [x] **不包含** Ollama 服务
- [x] Ollama 本地服务地址环境变量配置正确
- [x] docker-compose up 启动成功
- [x] 所有容器健康检查通过

## 数据库
- [x] Prisma 初始化成功
- [x] schema.prisma 文件存在
- [x] Agent 模型定义正确
- [x] Skill 模型定义正确
- [x] Tool 模型定义正确
- [x] Session 模型定义正确
- [x] Message 模型定义正确
- [x] Execution 模型定义正确
- [x] 数据库迁移执行成功
- [x] 表结构正确创建

## Fastify 应用
- [x] Fastify 应用创建成功
- [x] CORS 插件配置正确
- [x] 日志插件配置正确
- [x] GET /health 接口返回 200
- [x] 服务启动监听 3000 端口

## 环境配置
- [x] .env.example 文件存在
- [x] 数据库连接配置正确
- [x] Redis 连接配置正确
- [x] OLLAMA_BASE_URL 配置正确（指向本地服务）

## 开发脚本
- [x] npm run dev 热重载工作正常
- [x] npm run build 构建成功
- [x] npm run start 生产启动成功
