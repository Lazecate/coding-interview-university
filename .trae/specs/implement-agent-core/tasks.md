# Tasks

- [x] Task 1: 创建 Agent 类型定义
  - [x] SubTask 1.1: 创建 src/models/agent.types.ts - Agent 核心类型
  - [x] SubTask 1.2: 定义 AgentType、AgentStatus、AgentConfig 类型
  - [x] SubTask 1.3: 定义 Session、Message 相关类型

- [x] Task 2: 实现 Agent Service
  - [x] SubTask 2.1: 创建 src/services/agent.service.ts
  - [x] SubTask 2.2: 实现 createAgent 方法
  - [x] SubTask 2.3: 实现 getAgent/getAgents 方法
  - [x] SubTask 2.4: 实现 updateAgent 方法
  - [x] SubTask 2.5: 实现 deleteAgent 方法
  - [x] SubTask 2.6: 实现 updateAgentStatus 方法

- [x] Task 3: 实现 Session Service
  - [x] SubTask 3.1: 创建 src/services/session.service.ts
  - [x] SubTask 3.2: 实现 createSession 方法
  - [x] SubTask 3.3: 实现 getSession 方法
  - [x] SubTask 3.4: 实现 updateSessionContext 方法
  - [x] SubTask 3.5: 实现 endSession 方法

- [x] Task 4: 实现 Message Service
  - [x] SubTask 4.1: 创建 src/services/message.service.ts
  - [x] SubTask 4.2: 实现 addMessage 方法
  - [x] SubTask 4.3: 实现 getMessages 方法
  - [x] SubTask 4.4: 实现 getSessionMessages 方法

- [x] Task 5: 实现 Agent Chat Service
  - [x] SubTask 5.1: 创建 src/services/chat.service.ts
  - [x] SubTask 5.2: 实现 chat 方法（集成 LLM 层）
  - [x] SubTask 5.3: 实现 chatStream 方法（流式输出）
  - [x] SubTask 5.4: 实现上下文记忆管理
  - [x] SubTask 5.5: 实现 System Prompt 处理

- [x] Task 6: 创建 Agent API 路由
  - [x] SubTask 6.1: 创建 src/api/routes/agent.ts
  - [x] SubTask 6.2: 实现 Agent CRUD 路由
  - [x] SubTask 6.3: 实现 Agent 对话路由
  - [x] SubTask 6.4: 创建 src/api/routes/session.ts
  - [x] SubTask 6.5: 实现 Session 相关路由
  - [x] SubTask 6.6: 注册路由到 app.ts

- [x] Task 7: 验证测试
  - [x] SubTask 7.1: TypeScript 编译验证
  - [x] SubTask 7.2: ESLint 检查
  - [x] SubTask 7.3: 测试 Agent 创建和对话

# Task Dependencies
- [Task 2] depends on [Task 1]
- [Task 3] depends on [Task 1]
- [Task 4] depends on [Task 1]
- [Task 5] depends on [Task 2, Task 3, Task 4]
- [Task 6] depends on [Task 5]
- [Task 7] depends on [Task 6]
