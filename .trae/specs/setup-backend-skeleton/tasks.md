# Tasks

- [x] Task 1: 创建项目基础结构
  - [x] SubTask 1.1: 创建 backend 目录及子目录结构
  - [x] SubTask 1.2: 初始化 package.json（包名：@utenon/backend）
  - [x] SubTask 1.3: 创建 .nvmrc 文件（Node.js 20）
  - [x] SubTask 1.4: 创建 .gitignore 文件

- [x] Task 2: 配置 TypeScript
  - [x] SubTask 2.1: 创建 tsconfig.json（ES2022 + NodeNext + 路径别名）
  - [x] SubTask 2.2: 安装 TypeScript 相关依赖
  - [x] SubTask 2.3: 创建入口文件 src/index.ts

- [x] Task 3: 配置代码规范
  - [x] SubTask 3.1: 配置 ESLint
  - [x] SubTask 3.2: 配置 Prettier
  - [x] SubTask 3.3: 添加 lint 和 format 脚本

- [x] Task 4: 创建 Docker 环境
  - [x] SubTask 4.1: 创建 Dockerfile（多阶段构建）
  - [x] SubTask 4.2: 创建 docker-compose.yml（app + postgres + redis）
  - [x] SubTask 4.3: 创建 .env.example
  - [x] SubTask 4.4: 配置 Ollama 本地服务地址环境变量

- [x] Task 5: 初始化 Prisma
  - [x] SubTask 5.1: 安装 Prisma 依赖
  - [x] SubTask 5.2: 初始化 Prisma 配置
  - [x] SubTask 5.3: 创建数据模型（Agent, Skill, Tool, Session, Message, Execution）
  - [x] SubTask 5.4: 执行数据库迁移

- [x] Task 6: 创建 Fastify 应用
  - [x] SubTask 6.1: 安装 Fastify 及相关插件
  - [x] SubTask 6.2: 创建 src/app.ts 应用入口
  - [x] SubTask 6.3: 配置 CORS 插件
  - [x] SubTask 6.4: 配置日志插件
  - [x] SubTask 6.5: 创建健康检查接口 GET /health
  - [x] SubTask 6.6: 创建 src/index.ts 启动文件

- [x] Task 7: 配置开发脚本
  - [x] SubTask 7.1: 配置 dev 脚本（tsx --watch 热重载）
  - [x] SubTask 7.2: 配置 build 脚本
  - [x] SubTask 7.3: 配置 start 脚本

# Task Dependencies
- [Task 2] depends on [Task 1]
- [Task 3] depends on [Task 1]
- [Task 4] depends on [Task 1]
- [Task 5] depends on [Task 4]
- [Task 6] depends on [Task 2]
- [Task 7] depends on [Task 6]
