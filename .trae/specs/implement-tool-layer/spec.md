# Tool 层 Spec

## Why
为 Utenon 后端实现 Tool 管理和执行能力，Tool 是完全不涉及 AIGC 或 LLM 的功能单元，包括搜索、API调用、数据处理、文件操作等，为 Agent 提供能力扩展。

## What Changes
- 创建 Tool 类型定义和配置管理
- 实现 Tool Service（CRUD、状态管理）
- 实现 Tool Registry（注册、发现、动态加载）
- 实现 Tool Executor（Python/JavaScript 执行器）
- 创建 Tool API 路由
- 实现内置工具（calculator、text_transform）

## Impact
- Affected specs: 依赖 Agent 层
- Affected code: 创建 `src/services/tool.service.ts`、`src/executors/`、`src/api/routes/tool.ts`

## ADDED Requirements

### Requirement: Tool 类型定义
系统 SHALL 定义 Tool 核心类型：

```typescript
// Tool 分类
type ToolCategory = 'data' | 'compute' | 'integration' | 'system';

// Tool 执行类型
type ToolExecutionType = 'builtin' | 'plugin' | 'remote';

// Tool 定义
interface ToolDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  category: ToolCategory;
  tags: string[];
  
  inputSchema: JSONSchema;      // 输入参数定义
  outputSchema: JSONSchema;     // 输出结果定义
  
  execution: {
    type: ToolExecutionType;
    entrypoint: string;         // 入口函数/脚本路径
    runtime?: 'python' | 'nodejs';  // 运行时
    timeout: number;            // 超时时间（秒）
  };
  
  permissions: {
    network: boolean;
    filesystem: string[];       // 允许访问的路径
    envVars: string[];          // 需要的环境变量
  };
}

// Tool 执行请求
interface ToolExecutionRequest {
  toolId: string;
  input: Record<string, unknown>;
  agentId?: string;
  sessionId?: string;
}

// Tool 执行结果
interface ToolExecutionResult {
  success: boolean;
  output?: Record<string, unknown>;
  error?: string;
  duration: number;  // 执行时长（毫秒）
}
```

#### Scenario: Tool 类型定义正确
- **WHEN** 创建 Tool 定义
- **THEN** 必须指定 id、name、inputSchema、outputSchema、execution

### Requirement: Tool Service
系统 SHALL 提供 Tool Service：
- 创建 Tool
- 获取 Tool（单个/列表）
- 更新 Tool
- 删除 Tool
- 启用/禁用 Tool

#### Scenario: Tool CRUD 操作成功
- **WHEN** 调用 Tool Service 的 CRUD 方法
- **THEN** 数据库正确更新并返回结果

### Requirement: Tool Registry
系统 SHALL 提供 Tool Registry：
- 注册 Tool 到 Registry
- 从 Registry 获取 Tool
- 验证 Tool 是否已注册
- 支持动态加载

#### Scenario: Tool 注册成功
- **WHEN** Tool 被创建或启用
- **THEN** 自动注册到 Registry

#### Scenario: Tool 动态加载
- **WHEN** Agent 调用未加载的 Tool
- **THEN** 自动加载并缓存 Tool 实例

### Requirement: Tool Executor
系统 SHALL 提供 Tool Executor：
- Python 脚本执行器
- JavaScript/Node.js 脚本执行器
- 内置函数执行器
- 超时控制
- 错误处理

#### Scenario: Python 脚本执行成功
- **WHEN** 执行 Python 类型的 Tool
- **THEN** 通过 python3 执行脚本并返回结果

#### Scenario: 执行超时处理
- **WHEN** Tool 执行超过配置的超时时间
- **THEN** 终止执行并返回超时错误

### Requirement: 内置工具
系统 SHALL 提供以下内置工具：

| 工具 | 分类 | 说明 |
|------|------|------|
| calculator | compute | 数学计算 |
| text_transform | compute | 文本转换（大小写、编码等） |
| json_path | data | JSON 数据提取 |
| datetime | system | 日期时间处理 |

#### Scenario: 内置工具可用
- **WHEN** 系统启动时
- **THEN** 自动注册所有内置工具

### Requirement: Tool API 路由
系统 SHALL 提供 Tool API 路由：
- POST /api/tools - 创建 Tool
- GET /api/tools - 获取 Tool 列表
- GET /api/tools/:id - 获取单个 Tool
- PUT /api/tools/:id - 更新 Tool
- DELETE /api/tools/:id - 删除 Tool
- POST /api/tools/:id/execute - 执行 Tool

#### Scenario: API 路由正常工作
- **WHEN** 调用 Tool API
- **THEN** 返回正确的响应格式

### Requirement: Agent Tool 绑定
系统 SHALL 支持 Agent Tool 绑定：
- Agent 配置中的 allowed_tools 控制可用工具
- 执行前验证 Agent 是否有权限使用 Tool
- 记录 Tool 执行日志

#### Scenario: Tool 权限验证
- **WHEN** Agent 尝试调用 Tool
- **THEN** 验证 Tool 是否在 Agent 的 allowed_tools 列表中

### Requirement: 执行记录
系统 SHALL 记录 Tool 执行历史：
- 执行输入/输出
- 执行时长
- 执行状态
- 关联的 Agent/Session

#### Scenario: 执行记录保存
- **WHEN** Tool 执行完成
- **THEN** 保存执行记录到 Execution 表
