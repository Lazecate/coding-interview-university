# Skill 编排引擎 Spec

## Why
为 Utenon 后端实现 Skill 编排能力，Skill 是一套框架清晰、内容可灵活定义的 SOP（标准作业程序），包含多个 Workflow 定义，支持多步骤任务的自动化执行。

## What Changes
- 创建 Skill 类型定义和配置管理
- 实现 Skill Service（CRUD、状态管理）
- 实现 Workflow 解析器
- 实现 Step 执行器（tool_call, llm_call, transform）
- 创建 Skill API 路由

## Impact
- Affected specs: 依赖 Agent 层、Tool 层、LLM 层
- Affected code: 创建 `src/services/skill.service.ts`、`src/executors/skill/`、`src/api/routes/skill.ts`

## ADDED Requirements

### Requirement: Skill 类型定义
系统 SHALL 定义 Skill 核心类型：

```typescript
// Step 类型
type StepType = 'tool_call' | 'llm_call' | 'transform' | 'condition' | 'loop' | 'parallel';

// Step 定义
interface Step {
  id: string;
  name: string;
  type: StepType;
  
  // tool_call
  toolId?: string;
  parameters?: Record<string, unknown>;
  
  // llm_call
  prompt?: string;
  modelConfig?: { temperature?: number; maxTokens?: number };
  
  // transform
  transformation?: string;
  
  // 通用
  outputVariable?: string;
  condition?: string;
  onError?: 'continue' | 'stop' | 'retry';
}

// Workflow 定义
interface Workflow {
  id: string;
  name: string;
  description?: string;
  steps: Step[];
  timeout?: number;
}

// Skill 定义
interface SkillDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  tags: string[];
  
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  
  workflows: Workflow[];
  defaultWorkflowId: string;
  
  requiredTools?: string[];
  requiredSkills?: string[];
}

// Skill 执行请求
interface SkillExecutionRequest {
  skillId: string;
  workflowId?: string;
  input: Record<string, unknown>;
  agentId?: string;
  sessionId?: string;
}

// Skill 执行结果
interface SkillExecutionResult {
  success: boolean;
  output?: Record<string, unknown>;
  error?: string;
  duration: number;
  steps: StepResult[];
}

// Step 执行结果
interface StepResult {
  stepId: string;
  status: 'completed' | 'failed' | 'skipped';
  output?: Record<string, unknown>;
  error?: string;
  duration: number;
}
```

#### Scenario: Skill 类型定义正确
- **WHEN** 创建 Skill 定义
- **THEN** 必须指定 id、name、workflows

### Requirement: Skill Service
系统 SHALL 提供 Skill Service：
- 创建 Skill
- 获取 Skill（单个/列表）
- 更新 Skill
- 删除 Skill
- 启用/禁用 Skill

#### Scenario: Skill CRUD 操作成功
- **WHEN** 调用 Skill Service 的 CRUD 方法
- **THEN** 数据库正确更新并返回结果

### Requirement: Workflow 解析器
系统 SHALL 提供 Workflow 解析器：
- 解析 Workflow 定义
- 构建执行图
- 验证 Step 依赖关系

#### Scenario: Workflow 解析成功
- **WHEN** 解析有效的 Workflow 定义
- **THEN** 返回可执行的 Step 序列

### Requirement: Step 执行器
系统 SHALL 提供 Step 执行器：
- tool_call：调用 Tool
- llm_call：调用 LLM
- transform：数据转换

#### Scenario: tool_call 执行成功
- **WHEN** 执行 tool_call 类型的 Step
- **THEN** 调用指定的 Tool 并返回结果

#### Scenario: llm_call 执行成功
- **WHEN** 执行 llm_call 类型的 Step
- **THEN** 调用 LLM 并返回结果

### Requirement: Skill 执行引擎
系统 SHALL 提供 Skill 执行引擎：
- 顺序执行 Step
- 变量传递和上下文管理
- 错误处理
- 执行记录

#### Scenario: Skill 执行成功
- **WHEN** 执行 Skill
- **THEN** 按顺序执行所有 Step 并返回最终结果

### Requirement: Skill API 路由
系统 SHALL 提供 Skill API 路由：
- POST /api/skills - 创建 Skill
- GET /api/skills - 获取 Skill 列表
- GET /api/skills/:id - 获取单个 Skill
- PUT /api/skills/:id - 更新 Skill
- DELETE /api/skills/:id - 删除 Skill
- POST /api/skills/:id/execute - 执行 Skill

#### Scenario: API 路由正常工作
- **WHEN** 调用 Skill API
- **THEN** 返回正确的响应格式

### Requirement: 变量管理
系统 SHALL 支持变量管理：
- 输入变量
- Step 输出变量
- 变量引用语法 `${variables.name}`

#### Scenario: 变量传递正确
- **WHEN** Step 输出设置 outputVariable
- **THEN** 后续 Step 可以通过变量引用获取值
