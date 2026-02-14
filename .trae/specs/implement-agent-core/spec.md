# Agent 核心层 Spec

## Why
为 Utenon 后端实现 Agent 核心能力，包括 Agent 实例管理、会话管理、消息处理和基础对话能力，为后续 Skill 编排和 Tool 调用提供基础框架。

## What Changes
- 创建 Agent 类型定义和配置管理
- 实现 Agent Service（CRUD、状态管理）
- 实现 Session Service（会话管理）
- 实现 Message Service（消息管理）
- 实现 Agent 对话能力（集成 LLM 层）
- 创建 Agent API 路由

## Impact
- Affected specs: 依赖 LLM 层
- Affected code: 创建 `src/services/` 和 `src/api/routes/` 相关文件

## ADDED Requirements

### Requirement: Agent 类型定义
系统 SHALL 定义 Agent 核心类型：

```typescript
// Agent 类型等级
type AgentType = 'chat' | 'tool' | 'skill';

// Agent 状态
type AgentStatus = 'created' | 'active' | 'suspended' | 'terminated';

// Agent 配置
interface AgentConfig {
  // 后端配置
  model: {
    provider: string;
    modelId: string;
    temperature?: number;
    maxTokens?: number;
  };
  
  // 能力定义
  capabilities: {
    type: AgentType;
    allowedSkills?: string[];
    allowedTools?: string[];
  };
  
  // 状态管理
  memory: {
    type: 'short_term' | 'long_term' | 'none';
    maxHistory?: number;
  };
  
  // 系统提示
  systemPrompt?: string;
}

// Agent 实例
interface Agent {
  id: string;
  name: string;
  type: AgentType;
  description?: string;
  config: AgentConfig;
  status: AgentStatus;
  createdAt: Date;
  updatedAt: Date;
}
```

#### Scenario: Agent 类型定义正确
- **WHEN** 创建 Agent 实例
- **THEN** 必须指定 type、name、config

### Requirement: Agent Service
系统 SHALL 提供 Agent Service：
- 创建 Agent
- 获取 Agent（单个/列表）
- 更新 Agent
- 删除 Agent
- 更新 Agent 状态

#### Scenario: Agent CRUD 操作成功
- **WHEN** 调用 Agent Service 的 CRUD 方法
- **THEN** 数据库正确更新并返回结果

### Requirement: Session Service
系统 SHALL 提供 Session Service：
- 创建会话
- 获取会话
- 更新会话上下文
- 结束会话
- 获取会话历史

#### Scenario: 会话创建成功
- **WHEN** 用户发起对话
- **THEN** 创建新会话并关联 Agent

### Requirement: Message Service
系统 SHALL 提供 Message Service：
- 添加消息
- 获取消息列表
- 获取会话消息历史

#### Scenario: 消息保存成功
- **WHEN** 用户发送消息或 Agent 回复
- **THEN** 消息正确保存到数据库

### Requirement: Agent 对话能力
系统 SHALL 实现 Agent 对话能力：
- 集成 LLM 层进行对话
- 支持流式输出
- 支持上下文记忆
- 支持 System Prompt

#### Scenario: Agent 对话成功
- **WHEN** 用户向 Agent 发送消息
- **THEN** Agent 调用 LLM 生成回复并保存消息

#### Scenario: 流式对话成功
- **WHEN** 用户请求流式输出
- **THEN** 通过 AsyncIterable 返回流式内容

### Requirement: Agent API 路由
系统 SHALL 提供 Agent API 路由：
- POST /api/agents - 创建 Agent
- GET /api/agents - 获取 Agent 列表
- GET /api/agents/:id - 获取单个 Agent
- PUT /api/agents/:id - 更新 Agent
- DELETE /api/agents/:id - 删除 Agent
- POST /api/agents/:id/chat - Agent 对话
- POST /api/agents/:id/chat/stream - 流式对话
- POST /api/sessions - 创建会话
- GET /api/sessions/:id - 获取会话
- GET /api/sessions/:id/messages - 获取会话消息

#### Scenario: API 路由正常工作
- **WHEN** 调用 Agent API
- **THEN** 返回正确的响应格式

### Requirement: 错误处理
系统 SHALL 提供完善的错误处理：
- Agent 不存在
- Agent 状态不可用
- LLM 调用失败
- 参数验证失败

#### Scenario: 错误处理正确
- **WHEN** 发生错误
- **THEN** 返回统一的错误格式
