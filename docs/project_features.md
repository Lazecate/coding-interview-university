# Utenon 项目功能说明

> 本文档记录 Utenon Agent 集群系统的功能实现情况，标注各功能的实现状态。

**图例说明：**
- ✅ 已实现
- ⏳ 部分实现
- ❌ 待实现

---

## 一、项目概述

### 1.1 项目定位

**Utenon** 是一个 Agent 集群系统，旨在提供灵活、可扩展的 AI Agent 管理和编排能力。系统支持多种类型的 Agent、多模型 LLM 服务接入、自定义工具执行和技能编排等功能。

### 1.2 核心价值

| 价值点 | 说明 |
|--------|------|
| **多模型支持** | 接入 OpenAI、Anthropic、本地部署Ollama服务、阿里云百炼、智谱、硅基流动等多种 LLM云服务厂商|
| **能力分层** | Chat/Tool/Skill 三层的Agent 能力，可按需选择 |
| **工具扩展** | 内置多种工具，支持 Python/Plugin 自定义扩展 |
| **技能编排** | Workflow 可视化编辑，实现复杂任务自动化 |
| **灵活交互** | 支持对话界面、API 调用、自动运行多种交互方式 |

### 1.3 适用场景

- **智能客服**：多轮对话、知识问答
- **数据处理**：文档解析、数据转换、报表生成
- **自动化任务**：定时执行、批量处理
- **研发辅助**：代码审查、文档生成
- **企业集成**：API 对接、数据同步

---

## 二、系统架构

### 2.1 整体架构图 ✅ 已实现

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          Utenon 系统架构                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   前端层 (React 19 + Ant Design 6.x)                                        │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   AgentPage │ SkillPage │ ToolPage │ SettingsPage                   │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↕ HTTP/SSE                               │
│   后端层 (Node.js 20 + Fastify 5.x)                                         │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   REST API │ LLM Service │ Tool Executor │ Skill Executor           │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↕                                        │
│   数据层                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   PostgreSQL (Prisma ORM)  │  Redis (可选)                           │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 前后端分离架构 ✅ 已实现

| 层级 | 技术 | 说明 |
|------|------|------|
| **前端** | React 19 + TypeScript + Vite | SPA 单页应用 |
| **后端** | Node.js 20 + Fastify 5.x | REST API 服务 |
| **通信** | HTTP + SSE | 同步/流式通信 |

### 2.3 核心模块划分 ✅ 已实现

```
backend/src/
├── api/routes/          # REST API 路由
│   ├── agent.ts         # Agent 管理 API
│   ├── skill.ts         # Skill 管理 API
│   ├── tool.ts          # Tool 管理 API
│   ├── session.ts       # 会话管理 API
│   ├── conversation.ts  # 对话管理 API
│   ├── llm-provider.ts  # LLM 服务配置 API
│   └── file.ts          # 文件管理 API
│
├── services/            # 业务服务层
│   ├── agent.service.ts
│   ├── skill.service.ts
│   ├── tool.service.ts
│   ├── chat.service.ts
│   └── llm-provider.service.ts
│
├── llm/                 # LLM 服务层
│   ├── llm.service.ts   # 统一 LLM 服务
│   └── providers/       # 各模型提供商适配器
│
└── executors/           # 执行器层
    ├── builtin/         # 内置工具实现
    ├── tool.executor.ts # 工具执行器
    └── skill/           # 技能执行器
```

---

## 三、Agent 系统

### 3.1 Agent 类型与等级 ✅ 已实现

| 等级 | 类型 | 能力范围 | 自主性 | 典型场景 |
|------|------|----------|--------|----------|
| **L1** | Chat Agent | Dialog only | 低 | 咨询问答、内容生成、翻译 |
| **L2** | Tool Agent | Tools + Dialog | 中 | API调用、数据处理、文件操作 |
| **L3** | Skill Agent | Skills + Tools + Dialog | 高 | 复杂任务编排、多步骤工作流 |

**API 端点：**

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/agents | 创建 Agent |
| GET | /api/agents | 获取 Agent 列表 |
| GET | /api/agents/:id | 获取单个 Agent |
| PUT | /api/agents/:id | 更新 Agent |
| DELETE | /api/agents/:id | 删除 Agent |
| POST | /api/agents/:id/chat | Agent 对话（同步） |
| POST | /api/agents/:id/chat/stream | Agent 对话（流式） |

### 3.2 Agent 配置结构 ✅ 已实现

```typescript
interface AgentConfig {
  // 模型配置
  model: {
    provider: string;      // LLM Provider ID
    modelId: string;       // 模型 ID
    temperature: number;   // 温度参数 (0-2)
    maxTokens: number;     // 最大 Token 数
    timeout?: number;      // 超时时间（秒）
  };
  
  // 能力配置
  capabilities: {
    type: 'chat' | 'tool' | 'skill';  // Agent 类型
    allowedSkills: string[];           // 可用技能列表
    allowedTools: string[];            // 可用工具列表
  };
  
  // 记忆配置
  memory: {
    type: 'short_term' | 'long_term' | 'none';
    maxHistory: number;    // 最大历史消息数
  };
  
  // 系统提示词
  systemPrompt: string;
  
  // UI 配置
  ui: {
    adapter: 'chatbox' | 'input_only' | 'api' | 'autonomous';
    theme: 'auto' | 'light' | 'dark';
    showStatus: boolean;
    allowRetry: boolean;
    allowRegenerate: boolean;
  };
}
```

### 3.3 Agent UI 交互方式 ✅ 已实现

| 交互方式 | 说明 | 适用场景 |
|----------|------|----------|
| **ChatBox** | 完整对话界面，支持多轮对话 | 客服、咨询、交互式任务 |
| **InputOnly** | 单次输入，适合简单任务 | 快速问答、单次处理 |
| **API** | 程序调用，无前端界面 | 系统集成、自动化流程 |
| **Autonomous** | 自动运行，定时/事件触发 | 定时任务、监控告警 |

### 3.4 Agent 对话功能 ✅ 已实现

**同步对话：**

```typescript
// 请求
POST /api/agents/:id/chat
{
  "sessionId": "xxx",
  "message": "你好",
  "files": [{ "name": "doc.pdf", "path": "/uploads/xxx" }]
}

// 响应
{
  "messageId": "xxx",
  "content": "你好！有什么可以帮助你的？",
  "sessionId": "xxx"
}
```

**流式对话（SSE）：**

```typescript
// 请求
POST /api/agents/:id/chat/stream
{
  "sessionId": "xxx",
  "message": "写一首诗"
}

// 响应（Server-Sent Events）
data: {"type":"text","content":"春"}
data: {"type":"text","content":"风"}
data: {"type":"text","content":"吹"}
data: {"type":"done"}
```

**文件上传支持：**

- 支持多文件上传
- 文件大小限制：100MB
- 自动解析文件类型

### 3.5 Agent 与 Tool/Skill 交互机制 ✅ 已实现

#### 3.5.1 名称到 ID 的映射设计

系统采用**用户友好名称 + 内部 ID 映射**的双层设计：

| 层级 | 使用内容 | 说明 |
|------|---------|------|
| **用户交互层** | 名称（如 "API调用管理"、"Web Scraper"） | 用户友好的标识，LLM 可理解 |
| **LLM 工具定义** | 名称 | `function.name` 使用名称而非 ID |
| **代码执行层** | ID（如 `cmls502ir0004bws6v171qs7o`） | 可靠的唯一标识，用于实际执行 |

#### 3.5.2 工具定义生成流程

```typescript
// getToolDefinitions 方法
// LLM 收到的工具定义使用名称作为 function.name

// 内置工具示例
{
  type: 'function',
  function: {
    name: 'Web Scraper',        // 用户友好的名称
    description: '抓取网页内容，提取标题、描述、正文和链接',
    parameters: { ... }
  }
}

// Skill 示例
{
  type: 'function',
  function: {
    name: 'API调用管理',        // Skill 名称
    description: '执行技能: API调用管理',
    parameters: { ... }
  }
}
```

#### 3.5.3 执行时的名称映射

```typescript
// executeToolCalls 方法
// 构建名称 -> ID 的映射表

const skillNameToIdMap = new Map<string, string>();
skillNameToIdMap.set('API调用管理', 'cmls502ir0004bws6v171qs7o');
skillNameToIdMap.set('文本预处理', 'cmlx8rxcm000pq7s6i81nbnpf');

const toolNameToIdMap = new Map<string, string>();
toolNameToIdMap.set('Web Scraper', 'web_scraper');
toolNameToIdMap.set('HTTP Request', 'http_request');

// LLM 调用 "API调用管理" 时，通过名称查找 ID 并执行
const skillId = skillNameToIdMap.get('API调用管理');  // 返回 ID
```

#### 3.5.4 用户调用示例

用户可以通过自然语言调用工具和技能：

```
用户: "帮我调用 API调用管理 处理这个请求"
LLM: 识别到 "API调用管理"，调用对应的 Skill

用户: "使用 Web Scraper 抓取这个网页"
LLM: 识别到 "Web Scraper"，调用对应的内置工具
```

#### 3.5.5 关键代码文件

| 文件 | 说明 |
|------|------|
| [chat.service.ts](../backend/src/services/chat.service.ts) | `getToolDefinitions()` 生成工具定义，`executeToolCalls()` 执行映射 |
| [tool.registry.ts](../backend/src/executors/tool.registry.ts) | 内置工具注册表 |
| [skill.executor.ts](../backend/src/executors/skill/skill.executor.ts) | Skill 执行引擎 |
| [step.executor.ts](../backend/src/executors/skill/step.executor.ts) | Step 执行器 |

### 3.6 Agent 协作模式 ❌ 待实现

> 以下协作模式在架构设计中已规划，但尚未实现：

| 模式 | 说明 | 状态 |
|------|------|------|
| **委托模式** | 父 Agent 分解任务，委托给子 Agent 执行 | ❌ 待实现 |
| **协商模式** | 多个平级 Agent 交换信息、互相补充 | ❌ 待实现 |
| **竞争模式** | 多个 Agent 独立处理同一任务，选择最优结果 | ❌ 待实现 |
| **管道模式** | 顺序依赖，前一个输出是后一个输入 | ❌ 待实现 |

---

## 四、Skill 系统

### 4.1 Skill 基础管理 ✅ 已实现

**API 端点：**

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/skills | 创建 Skill |
| GET | /api/skills | 获取 Skill 列表 |
| GET | /api/skills/:id | 获取单个 Skill |
| PUT | /api/skills/:id | 更新 Skill |
| DELETE | /api/skills/:id | 删除 Skill |
| POST | /api/skills/:id/execute | 执行 Skill |
| POST | /api/skills/:id/enable | 启用 Skill |
| POST | /api/skills/:id/disable | 禁用 Skill |

**Skill 属性：**

| 属性 | 类型 | 说明 |
|------|------|------|
| name | string | 技能名称 |
| version | string | 版本号（默认 1.0.0） |
| description | string | 描述 |
| tags | string[] | 标签 |
| status | string | 状态（active/inactive） |

### 4.2 Skill 结构定义 ✅ 已实现

```typescript
interface SkillConfig {
  // 输入参数 Schema
  inputSchema: JSONSchema;
  
  // 输出结果 Schema
  outputSchema: JSONSchema;
  
  // 工作流列表
  workflows: Workflow[];
  
  // 默认工作流 ID
  defaultWorkflowId: string;
  
  // 依赖的工具
  requiredTools: string[];
  
  // 依赖的技能
  requiredSkills: string[];
}
```

### 4.3 Workflow 编辑器 ✅ 已实现

前端提供可视化的 Workflow 编辑界面：

- 支持创建多个 Workflow
- 每个 Workflow 包含多个 Step
- 可设置默认 Workflow

**Workflow 结构：**

```typescript
interface Workflow {
  id: string;
  name: string;
  steps: Step[];
}
```

### 4.4 Step 类型 ⏳ 部分实现

| Step 类型 | 说明 | 状态 |
|-----------|------|------|
| `tool_call` | 调用工具 | ✅ 已实现 |
| `llm_call` | LLM 推理 | ✅ 已实现 |
| `condition` | 条件分支 | ✅ 已实现 |
| `transform` | 数据转换 | ✅ 已实现 |
| `dialog` | 与用户交互 | ❌ 待实现 |
| `loop` | 循环执行 | ❌ 待实现 |
| `parallel` | 并行执行 | ❌ 待实现 |

**已实现的 Step 结构：**

```typescript
interface Step {
  id: string;
  type: 'tool_call' | 'llm_call' | 'condition' | 'transform';
  name: string;
  
  // tool_call 配置
  toolId?: string;           // 工具 ID（使用小写下划线格式，如 web_scraper）
  parameters?: Record<string, unknown>;
  
  // llm_call 配置
  prompt?: string;
  modelConfig?: { temperature?: number; maxTokens?: number };
  
  // condition 配置（分支结构）
  branches?: Branch[];
  defaultSteps?: Step[];
  
  // transform 配置
  transformation?: string;
  
  // 通用配置
  outputVariable?: string;   // 输出变量名
  outputField?: string;      // 输出字段名
  onError?: 'continue' | 'stop' | 'retry';
  maxRetries?: number;
}

// 分支定义
interface Branch {
  id: string;
  name: string;
  condition: BranchCondition;
  steps: Step[];
}

// 分支条件
interface BranchCondition {
  variable: string;                              // 变量名
  operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'matches' | 'in';
  value: string | string[];                      // 比较值
}
```

**Step 执行流程：**

```
Skill 执行
    ↓
Workflow 选择（默认或指定）
    ↓
Step 顺序执行
    ├── tool_call: 调用工具执行器
    ├── llm_call: 调用 LLM 推理
    ├── condition: 评估条件，选择分支执行
    └── transform: 执行数据转换
    ↓
输出结果提取
```

### 4.5 Skill 执行引擎 ✅ 已实现

**已实现：**
- ✅ 基础执行流程
- ✅ Step 顺序执行
- ✅ 执行结果记录
- ✅ 条件分支执行（condition step）
- ✅ 数据转换（transform step）
- ✅ 变量引用解析（`${variables.xxx}`）
- ✅ 执行进度回调（SSE 推送）
- ✅ 错误处理（onError 配置）

**待实现：**
- ❌ 状态管理（暂停/恢复）
- ❌ 错误重试机制（maxRetries）
- ❌ 并行执行优化

**执行流程图：**

```
┌─────────────────────────────────────────────────────────────┐
│                    Skill 执行流程                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  1. 获取 Skill 定义                                          │
│     └── skillService.getDefinition(skillId)                 │
│                                                             │
│  2. 检查 Skill 可用性                                        │
│     └── skillService.isAvailable(skillId)                   │
│                                                             │
│  3. 选择 Workflow                                            │
│     └── defaultWorkflowId 或指定 workflowId                  │
│                                                             │
│  4. 验证并解析 Workflow                                      │
│     ├── workflowParser.validate()                           │
│     └── workflowParser.buildExecutionGraph()                │
│                                                             │
│  5. 顺序执行 Steps                                           │
│     ├── tool_call → toolExecutor.execute()                  │
│     ├── llm_call → llmService.chat()                        │
│     ├── condition → 评估条件，执行分支                        │
│     └── transform → 执行转换函数                             │
│                                                             │
│  6. 提取输出结果                                             │
│     └── 根据 outputSchema 提取 outputFields                  │
│                                                             │
│  7. 记录执行结果                                             │
│     └── prisma.execution.create()                           │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 4.6 Skill 内工具 ID 规范 ✅ 已实现

**重要：** Skill 的 Step 中引用工具时，`toolId` 必须使用**小写下划线格式**：

| 正确格式 | 错误格式 |
|---------|---------|
| `web_scraper` | `Web_Scraper` |
| `http_request` | `Http_Request` |
| `json_path` | `JSON_Path` |
| `document_parser` | `Document_Parser` |

**内置工具 ID 列表：**

| 工具名称 | toolId |
|---------|--------|
| Calculator | `calculator` |
| Text Transform | `text_transform` |
| JSON Path | `json_path` |
| DateTime | `datetime` |
| File Info | `file_info` |
| Document Parser | `document_parser` |
| PDF Parser | `pdf_parser` |
| HTTP Request | `http_request` |
| Web Scraper | `web_scraper` |
| Text to Image | `text_to_image` |

---

## 五、Tool 系统

### 5.1 Tool 基础管理 ✅ 已实现

**API 端点：**

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/tools | 创建 Tool |
| GET | /api/tools | 获取 Tool 列表 |
| GET | /api/tools/:id | 获取单个 Tool |
| PUT | /api/tools/:id | 更新 Tool |
| DELETE | /api/tools/:id | 删除 Tool（仅非内置工具） |
| POST | /api/tools/:id/execute | 执行 Tool |
| POST | /api/tools/:id/enable | 启用 Tool |
| POST | /api/tools/:id/disable | 禁用 Tool |

### 5.2 Tool 分类 ✅ 已实现

| 类别 | 英文 | 说明 |
|------|------|------|
| 计算 | compute | 数学计算、文本处理 |
| 数据 | data | 数据提取、转换 |
| 系统 | system | 日期时间、系统操作 |
| 网络 | network | HTTP 请求、网页抓取 |
| 文件 | file | 文件解析、信息读取 |
| AI | ai | AI 生成、图像/视频生成 |

### 5.3 Tool 执行类型 ✅ 已实现

| 执行类型 | 说明 | 适用场景 |
|----------|------|----------|
| **builtin** | 内置执行，TypeScript 函数 | 高性能、常用工具 |
| **python** | Python 脚本执行 | 数据处理、AI 脚本 |
| **plugin** | 插件扩展，动态加载代码 | 用户自定义工具 |

### 5.4 内置工具列表 ✅ 已实现

| 工具名称 | 类别 | 功能描述 |
|----------|------|----------|
| **Calculator** | compute | 数学表达式计算 |
| **Text Transform** | compute | 文本转换（大小写、Base64、URL编码等） |
| **JSON Path** | data | JSON 路径提取，支持嵌套解析 |
| **DateTime** | system | 日期时间操作（获取、解析、计算） |
| **File Info** | file | 文件元数据读取，判断文件类型 |
| **Document Parser** | file | 多格式文档解析（PDF、DOCX、TXT、CSV、JSON） |
| **PDF Parser** | file | PDF 文件解析，提取文本内容 |
| **HTTP Request** | network | 发送 HTTP 请求（GET、POST、PUT、DELETE） |
| **Web Scraper** | network | 网页抓取，提取标题、正文、链接 |
| **Text to Image** | ai | 文生图/视频，支持多模型（万相、千问、Z-Image） |

**工具详细说明：**

#### Calculator
```typescript
// 输入
{
  "expression": "2 + 3 * 4"
}

// 输出
{
  "expression": "2 + 3 * 4",
  "result": 14,
  "type": "number"
}
```

#### Text Transform
```typescript
// 输入
{
  "text": "Hello World",
  "operation": "lowercase"  // uppercase/lowercase/capitalize/reverse/trim/base64_encode/base64_decode/url_encode/url_decode/clean
}

// 输出
{
  "original": "Hello World",
  "operation": "lowercase",
  "result": "hello world",
  "length": 11
}
```

#### JSON Path
```typescript
// 输入
{
  "data": { "user": { "name": "张三" } },
  "path": "$.user.name"
}

// 输出
{
  "success": true,
  "path": "$.user.name",
  "value": "张三",
  "type": "string"
}
```

#### DateTime
```typescript
// 输入
{
  "operation": "now"  // now/parse/timestamp/add/subtract
}

// 输出
{
  "operation": "now",
  "iso": "2026-02-20T10:30:00.000Z",
  "timestamp": 1739961000000,
  "year": 2026,
  "month": 2,
  "day": 20
}
```

#### HTTP Request
```typescript
// 输入
{
  "url": "https://api.example.com/data",
  "method": "GET",
  "headers": { "Authorization": "Bearer xxx" },
  "timeout": 30000
}

// 输出
{
  "success": true,
  "status": 200,
  "statusText": "OK",
  "data": { ... }
}
```

#### Web Scraper
```typescript
// 输入
{
  "url": "https://example.com",
  "selector": "article",  // 可选
  "timeout": 30000
}

// 输出
{
  "success": true,
  "url": "https://example.com",
  "title": "Example Domain",
  "description": "...",
  "textContent": "...",
  "links": ["https://example.com/page1", ...]
}
```

#### Text to Image
```typescript
// 输入
{
  "prompt": "一只可爱的猫咪",
  "model": "qwen-image-plus",  // 可选: auto/wan2.6-t2i/qwen-image-plus/qwen-image-max/qwen-image-plus-2026-01-09/z-image-turbo/wan2.6-t2v/wan2.6-i2v/wan2.6-i2v-flash
  "quality": "high",  // 可选: fast/standard/high/ultra
  "size": "1024*1024",  // 可选: 1024*1024/1280*720/720*1280
  "seed": 42,  // 可选，随机种子
  "negative_prompt": "模糊,低质量"  // 可选，负面提示词
}

// 输出
{
  "success": true,
  "data": {
    "images": ["https://dashscope-result-xxx.png"],
    "model": "qwen-image-plus",
    "modelId": "qwen-image-plus",
    "quality": "high",
    "description": "千问图像Plus - 高质量图像生成",
    "prompt": "一只可爱的猫咪",
    "size": "1024*1024",
    "requestId": "xxx"
  }
}
```

**支持的模型：**

| 模型 | 类型 | 说明 | 调用方式 |
|------|------|------|----------|
| `wan2.6-t2i` | 文生图 | 万相2.6文生图 - 通用场景 | 异步 |
| `qwen-image-plus` | 文生图 | 千问图像Plus - 高质量，擅长复杂文本 | 异步 |
| `qwen-image-max` | 文生图 | 千问图像Max - 最高质量 | 同步 |
| `qwen-image-plus-2026-01-09` | 文生图 | 千问图像Plus 2026-01-09版本 | 同步 |
| `z-image-turbo` | 文生图 | Z-Image Turbo - 快速生成 | 同步 |
| `wan2.6-t2v` | 文生视频 | 万相2.6文生视频 | 异步 |
| `wan2.6-i2v` | 图生视频 | 万相2.6图生视频 | 异步 |
| `wan2.6-i2v-flash` | 图生视频 | 万相2.6图生视频Flash - 快速 | 异步 |

**配置要求：**
- 需要配置 `BAILIAN_API_KEY` 环境变量（阿里云百炼 API Key）

### 5.5 工具创建助手 ✅ 已实现

系统提供 AI 驱动的工具创建助手，通过自然语言对话创建自定义工具：

**功能特点：**
- 通过对话描述工具需求
- 自动生成 Python 代码
- 自动生成输入/输出 Schema
- 支持测试和调试

**访问路径：** `/tools/creator`

---

## 六、LLM 多模型支持

### 6.1 支持的模型提供商 ✅ 已实现

| 提供商 | 类型 | 支持模型 | 配置要求 |
|--------|------|----------|----------|
| **OpenAI** | 云端 | GPT-4.1, GPT-4o, GPT-4o-mini, o3, o4-mini | API Key |
| **Anthropic** | 云端 | Claude 3.5 Sonnet, Claude 4 Opus/Sonnet | API Key |
| **Ollama** | 本地 | Llama 3.2, Qwen, 等开源模型 | Base URL |
| **硅基流动** | 云端 | Qwen3, DeepSeek-V3, DeepSeek-R1 | API Key |
| **智谱云** | 云端 | GLM-4 Plus, GLM-4 Flash, GLM-4V | API Key |
| **Azure OpenAI** | 云端 | Azure 部署的 GPT 模型 | API Key + Base URL |
| **自定义** | - | 兼容 OpenAI API 的服务 | API Key + Base URL |

### 6.2 LLM Provider 管理 ✅ 已实现

**API 端点：**

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/llm-providers | 获取 Provider 列表 |
| GET | /api/llm-providers/:id | 获取单个 Provider |
| POST | /api/llm-providers | 创建 Provider |
| PUT | /api/llm-providers/:id | 更新 Provider |
| DELETE | /api/llm-providers/:id | 删除 Provider |
| POST | /api/llm-providers/:id/set-default | 设为默认 Provider |

**Provider 配置结构：**

```typescript
interface LLMProvider {
  id: string;
  name: string;
  type: 'openai' | 'anthropic' | 'ollama' | 'azure' | 'siliconflow' | 'zhipu' | 'custom';
  baseUrl: string;
  apiKey?: string;
  models: string[];              // 对话模型列表
  embeddingModels: EmbeddingModel[];  // 嵌入模型列表
  defaultModel?: string;
  defaultEmbeddingModel?: string;
  maxTokens: number;
  temperature: number;
  timeout: number;
  ollamaConfig?: {               // Ollama 专用配置
    numCtx?: number;
    numGpu?: number;
    numThread?: number;
  };
  isDefault: boolean;
  status: 'active' | 'inactive';
}
```

**前端功能：**
- ✅ Provider 列表展示
- ✅ 创建/编辑/删除 Provider
- ✅ 设置默认 Provider
- ✅ 从服务端获取模型列表（Ollama、硅基流动、智谱）
- ✅ 连接测试

### 6.3 统一接口设计 ✅ 已实现

**LLM 服务接口：**

```typescript
interface LLMService {
  // 同步调用
  chat(params: ChatParams): Promise<ChatResponse>;
  
  // 流式调用
  chatStream(params: ChatParams): AsyncIterable<StreamChunk>;
}
```

**各 Provider 适配器：**

```
backend/src/llm/providers/
├── openai.provider.ts      # OpenAI 适配器
├── anthropic.provider.ts   # Anthropic 适配器
├── ollama.provider.ts      # Ollama 适配器
├── siliconflow.provider.ts # 硅基流动适配器
└── zhipu.provider.ts       # 智谱适配器
```

### 6.4 嵌入模型支持 ❌ 待实现

> 以下功能在架构设计中已规划，但尚未实现：

- ❌ 向量嵌入接口
- ❌ RAG 检索增强生成
- ❌ 向量数据库集成（pgvector/Qdrant）

---

## 七、数据库设计

### 7.1 数据库选型 ✅ 已实现

| 组件 | 技术 | 说明 |
|------|------|------|
| 数据库 | PostgreSQL 15+ | 关系型数据库 |
| ORM | Prisma 6.x | 类型安全 ORM |

### 7.2 数据表结构 ✅ 已实现

#### Agent 表
```prisma
model Agent {
  id          String   @id @default(cuid())
  name        String
  type        String   // chat, tool, skill
  description String?
  config      Json     // Agent 配置
  status      String   @default("active")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  
  conversations Conversation[]
  sessions      Session[]
  executions    Execution[]
}
```

#### Conversation 表
```prisma
model Conversation {
  id        String   @id @default(cuid())
  agentId   String
  agent     Agent    @relation(fields: [agentId], references: [id])
  title     String?
  status    String   @default("active")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  
  sessions Session[]
}
```

#### Session 表
```prisma
model Session {
  id             String   @id @default(cuid())
  conversationId String
  conversation   Conversation @relation(...)
  agentId        String
  agent          Agent    @relation(...)
  context        Json?
  status         String   @default("active")
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  
  messages    Message[]
  executions  Execution[]
}
```

#### Message 表
```prisma
model Message {
  id        String   @id @default(cuid())
  sessionId String
  session   Session  @relation(...)
  role      String   // user, agent, system
  content   String   @db.Text
  metadata  Json?
  createdAt DateTime @default(now())
}
```

#### Skill 表
```prisma
model Skill {
  id          String   @id @default(cuid())
  name        String
  version     String   @default("1.0.0")
  description String?
  config      Json     // Skill 配置
  status      String   @default("active")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  
  executions Execution[]
}
```

#### Tool 表
```prisma
model Tool {
  id          String   @id @default(cuid())
  name        String
  version     String   @default("1.0.0")
  description String?
  category    String   // data, compute, integration, system, network, file
  config      Json     // Tool 配置
  code        String?  @db.Text // 执行代码（plugin/python 类型）
  status      String   @default("active")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  
  executions Execution[]
}
```

#### Execution 表
```prisma
model Execution {
  id        String   @id @default(cuid())
  agentId   String
  agent     Agent    @relation(...)
  sessionId String?
  session   Session? @relation(...)
  skillId   String?
  skill     Skill?   @relation(...)
  toolId    String?
  tool      Tool?    @relation(...)
  
  type      String   // skill, tool, workflow
  input     Json
  output    Json?
  status    String   @default("pending")
  error     String?  @db.Text
  duration  Int?
  createdAt DateTime @default(now())
  endedAt   DateTime?
}
```

#### LLMProvider 表
```prisma
model LLMProvider {
  id                    String   @id @default(cuid())
  name                  String
  type                  String
  baseUrl               String
  apiKey                String?
  models                Json
  embeddingModels       Json
  defaultModel          String?
  defaultEmbeddingModel String?
  maxTokens             Int      @default(4096)
  temperature           Float    @default(0.7)
  timeout               Int      @default(30000)
  ollamaConfig          Json?
  providerConfig        Json?
  isDefault             Boolean  @default(false)
  status                String   @default("active")
  createdAt             DateTime @default(now())
  updatedAt             DateTime @updatedAt
}
```

### 7.3 表关系图 ✅ 已实现

```
┌─────────────┐       ┌─────────────────┐       ┌─────────────┐
│   Agent     │───┬───│  Conversation   │───────│   Session   │
└─────────────┘   │   └─────────────────┘       └─────────────┘
      │           │                                   │
      │           │                                   │
      │           └───────────────────────────────────┤
      │                                               │
      ▼                                               ▼
┌─────────────┐                               ┌─────────────┐
│  Execution  │◄──────────────────────────────│   Message   │
└─────────────┘                               └─────────────┘
      │
      ├──────────────┬──────────────┐
      ▼              ▼              ▼
┌─────────────┐ ┌─────────────┐ ┌─────────────┐
│    Skill    │ │    Tool     │ │ LLMProvider │
└─────────────┘ └─────────────┘ └─────────────┘
```

---

## 八、执行器类型

### 8.1 BuiltinExecutor ✅ 已实现

**特点：**
- 直接执行 TypeScript 函数
- 最高性能，无需启动外部进程
- 适用于常用、稳定的工具

**实现位置：** `backend/src/executors/builtin/`

**示例：**

```typescript
// calculator.ts
export async function calculator(input: { expression: string }) {
  const result = evaluate(input.expression);
  return {
    expression: input.expression,
    result,
    type: typeof result,
  };
}
```

### 8.2 PythonExecutor ✅ 已实现

**特点：**
- 动态生成 Python 代码执行
- 支持丰富的数据处理库
- 适用于 AI 脚本、数据分析

**实现位置：** `backend/src/executors/python.executor.ts`

**执行流程：**
1. 从数据库获取工具代码
2. 包装代码，添加输入/输出处理
3. 创建临时 Python 文件
4. 执行 `python3` 命令
5. 解析 JSON 输出
6. 清理临时文件

**代码包装示例：**

```python
# 原始代码
def process(input):
    return {"result": input["text"].upper()}

# 包装后
import json
import sys

def process(input):
    return {"result": input["text"].upper()}

input_data = json.loads(sys.argv[1])
result = process(input_data)
print("===JSON_OUTPUT===")
print(json.dumps(result))
print("===END_JSON_OUTPUT===")
```

### 8.3 JavaScriptExecutor ✅ 已实现

**特点：**
- 执行 Node.js 脚本
- 轻量级，启动快速
- 适用于简单工具场景

**实现位置：** `backend/src/executors/javascript.executor.ts`

### 8.4 PluginExecutor ✅ 已实现

**特点：**
- 动态加载用户定义的插件代码
- 代码存储在数据库中
- 支持运行时更新

**实现位置：** `backend/src/executors/plugin.executor.ts`

**代码加载流程：**
1. 从数据库获取工具代码
2. 使用 `new Function()` 创建函数
3. 注册到 PluginFunctions Map
4. 执行时直接调用

---

## 九、前端界面

### 9.1 技术栈 ✅ 已实现

| 技术 | 版本 | 说明 |
|------|------|------|
| React | 19.x | UI 框架 |
| TypeScript | 5.x | 类型安全 |
| Ant Design | 6.x | UI 组件库 |
| Zustand | 5.x | 状态管理 |
| React Query | 5.x | 服务端状态管理 |
| React Router | 7.x | 路由管理 |
| Vite | 7.x | 构建工具 |

### 9.2 页面模块 ✅ 已实现

| 页面 | 路径 | 功能 |
|------|------|------|
| ChatPage | /chat | 对话列表和聊天界面 |
| AgentPage | /agent | Agent 管理列表 |
| AgentViewPage | /agent/:id | Agent 对话视图 |
| SkillPage | /skill | Skill 管理列表 |
| ToolPage | /tool | Tool 管理列表 |
| ToolDetailPage | /tool/:id | Tool 详情查看 |
| ToolTestPage | /tool/:id/test | Tool 测试界面 |
| ToolCreatorPage | /tool/creator | AI 工具创建助手 |
| SettingsPage | /settings | LLM 服务设置 |

### 9.3 核心组件 ✅ 已实现

#### ChatBox 组件
- 消息列表展示
- 流式输出支持
- 文件上传支持
- 消息状态显示

#### InputBox 组件
- 文本输入
- 文件选择
- 发送/取消按钮

#### MessageList 组件
- 消息渲染
- Markdown 支持
- 代码高亮

#### WorkflowEditor 组件
- Workflow 列表管理
- Step 添加/编辑/删除
- 可视化编辑界面

#### JsonEditor 组件
- JSON 编辑
- 语法高亮
- 格式化

#### MarkdownEditor 组件
- Markdown 编辑
- 预览功能

---

## 十、文件系统

### 10.1 文件上传 ✅ 已实现

**API 端点：**

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/files/upload | 上传文件 |
| GET | /api/files | 获取文件列表 |
| GET | /api/files/browse | 浏览文件系统 |
| POST | /api/files/select | 选择文件 |

**上传配置：**
- 最大文件大小：100MB
- 存储位置：`backend/uploads/`

**上传响应：**

```json
{
  "files": [
    {
      "id": "base64-encoded-path",
      "filename": "document.pdf",
      "path": "/uploads/1739961000000-document.pdf",
      "size": 102400,
      "mimeType": "application/pdf"
    }
  ]
}
```

### 10.2 文件浏览 ✅ 已实现

- 支持浏览服务器文件系统
- 返回文件/目录列表
- 支持路径导航

---

## 十一、待实现功能清单

### 11.1 高优先级

| 功能 | 说明 | 预计工作量 |
|------|------|------------|
| Agent 协作模式 | 委托/协商/竞争/管道模式 | 大 |
| Skill 完整编排引擎 | 条件分支、循环、并行执行 | 大 |
| WebSocket 实时通信 | 替代 SSE，支持双向通信 | 中 |

### 11.2 中优先级

| 功能 | 说明 | 预计工作量 |
|------|------|------------|
| 向量数据库/RAG | pgvector 集成，知识库检索 | 大 |
| 嵌入模型支持 | 文本向量化，语义搜索 | 中 |
| 定时任务 | Autonomous Agent 定时触发 | 中 |
| 执行历史查看 | Execution 详细记录和回放 | 小 |

### 11.3 低优先级

| 功能 | 说明 | 预计工作量 |
|------|------|------------|
| 企业接入层 | SQL/Document/API Connector | 大 |
| 多租户支持 | 租户隔离，权限管理 | 大 |
| 权限管理系统 | RBAC 权限控制 | 中 |
| 监控告警 | 性能监控，异常告警 | 中 |
| 审计日志 | 操作日志记录和查询 | 小 |

---

## 十二、任务队列系统

### 12.1 任务队列架构 ✅ 已实现

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────▶│   API       │────▶│   Redis     │
│  (飞书/API) │     │  (Fastify)  │     │   Queue     │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                    ┌─────────────┐             │
                    │   Worker    │◀────────────┘
                    │  (独立进程)  │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │  ChatService│
                    │  (LLM调用)  │
                    └─────────────┘
```

### 12.2 关键特性 ✅ 已实现

| 特性 | 说明 |
|------|------|
| 多 Agent 并行 | 每个 Worker 独立处理任务，支持多 Agent 同时工作 |
| 任务持久化 | 数据库 + Redis 双重存储，任务不丢失 |
| 任务优先级 | 支持紧急、高、正常、低四个优先级 |
| 自动重试 | 失败任务自动重试，指数退避 |
| 任务状态追踪 | 完整的任务生命周期状态管理 |
| 故障隔离 | Worker 崩溃不影响 API 服务 |

### 12.3 任务 API 端点 ✅ 已实现

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/agents/:id/chat/async | 提交异步对话任务 |
| GET | /api/tasks/:taskId | 查询任务状态 |
| GET | /api/agents/:id/tasks/stats | 获取 Agent 任务统计 |

### 12.4 异步对话 API ✅ 已实现

**提交任务：**

```bash
POST /api/agents/:id/chat/async
Content-Type: application/json

{
  "message": "用户消息内容",
  "sessionId": "会话 ID（可选）",
  "files": [
    { "name": "文件名", "path": "文件路径" }
  ],
  "priority": 5  // 0=紧急, 1=高, 5=正常, 10=低
}
```

**响应：**

```json
{
  "taskId": "uuid",
  "dbTaskId": "uuid",
  "status": "pending",
  "message": "Task submitted successfully"
}
```

### 12.5 任务状态查询 ✅ 已实现

```bash
GET /api/tasks/:taskId
```

**响应：**

```json
{
  "id": "数据库任务 ID",
  "taskId": "BullMQ 任务 ID",
  "taskType": "chat",
  "agentId": "agent-id",
  "status": "completed",
  "message": "用户消息",
  "priority": 5,
  "retryCount": 0,
  "error": null,
  "result": {
    "sessionId": "会话 ID",
    "messageId": "消息 ID",
    "content": "Agent 回复内容"
  },
  "duration": 2500,
  "createdAt": "2024-01-01T00:00:00.000Z",
  "startedAt": "2024-01-01T00:00:01.000Z",
  "completedAt": "2024-01-01T00:00:03.500Z"
}
```

**任务状态说明：**

| 状态 | 说明 |
|------|------|
| pending | 任务已提交，等待处理 |
| waiting | 任务在队列中等待 |
| active | 任务正在执行 |
| completed | 任务执行成功 |
| failed | 任务执行失败 |
| cancelled | 任务已取消 |
| delayed | 任务延迟执行 |

### 12.6 Agent 任务统计 ✅ 已实现

```bash
GET /api/agents/:id/tasks/stats
```

**响应：**

```json
{
  "pending": 2,
  "active": 1,
  "completed": 10,
  "failed": 0
}
```

### 12.7 使用场景 ✅ 已实现

**场景 1：飞书群聊消息处理**

```typescript
// 飞书接收到消息
const { taskId } = await fetch('/api/agents/xxx/chat/async', {
  method: 'POST',
  body: {
    message: message.content,
    chatId: message.chatId,
    priority: 5
  }
});

// 轮询任务状态
const task = await fetch(`/api/tasks/${taskId}`);
if (task.status === 'completed') {
  await sendToFeishu(task.result.content);
}
```

**场景 2：多 Agent 并行处理**

```typescript
// 同时向不同 Agent 提交任务
const tasks = await Promise.all([
  fetch('/api/agents/agent-a/chat/async', { body: { message: '任务A' } }),
  fetch('/api/agents/agent-b/chat/async', { body: { message: '任务B' } }),
  fetch('/api/agents/agent-c/chat/async', { body: { message: '任务C' } }),
]);
// 三个任务会并行执行，互不阻塞
```

**场景 3：高优先级任务**

```typescript
await fetch('/api/agents/xxx/chat/async', {
  body: {
    message: '紧急问题',
    priority: 0  // 紧急优先级
  }
});
```

### 12.8 核心代码文件

| 文件 | 说明 |
|------|------|
| [queue/types.ts](../backend/src/queue/types.ts) | 任务类型定义 |
| [queue/config.ts](../backend/src/queue/config.ts) | 队列配置 |
| [queue/index.ts](../backend/src/queue/index.ts) | 队列初始化 |
| [queue/task.queue.ts](../backend/src/queue/task.queue.ts) | 任务提交接口 |
| [worker/base.handler.ts](../backend/src/worker/base.handler.ts) | 处理器基类 |
| [worker/chat.handler.ts](../backend/src/worker/chat.handler.ts) | 聊天处理器 |
| [worker/feishu.handler.ts](../backend/src/worker/feishu.handler.ts) | 飞书消息处理器 |
| [worker/index.ts](../backend/src/worker/index.ts) | Worker 入口 |

---

## 十三、飞书集成

### 13.1 飞书连接器架构 ✅ 已实现

```
┌─────────────────────────────────────────────────────────────────┐
│                      飞书集成架构                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   飞书用户                                                      │
│       │                                                         │
│       ▼                                                         │
│   ┌─────────────┐     ┌─────────────┐     ┌─────────────┐      │
│   │ 飞书服务器  │────▶│  WebSocket  │────▶│  任务队列   │      │
│   │             │     │  ws-client  │     │  (BullMQ)   │      │
│   └─────────────┘     └─────────────┘     └──────┬──────┘      │
│                                                  │              │
│                           ┌──────────────────────┘              │
│                           ▼                                     │
│   ┌─────────────┐     ┌─────────────┐     ┌─────────────┐      │
│   │ 飞书客户端  │◀────│  Worker     │────▶│  LLM服务    │      │
│   │  (SDK)      │     │  feishu     │     │  (Ollama)   │      │
│   └─────────────┘     │  .handler   │     └─────────────┘      │
│                       └─────────────┘                          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 13.2 核心功能 ✅ 已实现

| 功能 | 说明 |
|------|------|
| **WebSocket 连接** | 实时接收飞书群聊和私聊消息 |
| **消息去重** | 自动过滤飞书重复推送的消息 |
| **文档链接提取** | 自动识别并读取飞书文档内容 |
| **流式回复** | 支持长文本分片预览 |
| **云文档生成** | 超过500字符自动生成飞书文档 |
| **卡片消息** | 使用飞书交互式卡片展示回复 |
| **多 Agent 支持** | 不同群可绑定不同 Agent |

### 13.3 飞书消息处理流程 ✅ 已实现

```
用户发送消息
    │
    ▼
WebSocket 接收
    │
    ▼
消息解析（提取文本、文档链接）
    │
    ▼
提交任务到队列
    │
    ▼
Worker 异步处理
    │
    ├──▶ LLM 生成回复
    │
    ├──▶ 超过500字符？
    │       ├── 是 → 生成飞书云文档
    │       └── 否 → 直接发送文本
    │
    └──▶ 发送卡片消息到飞书
```

### 13.4 飞书配置 ✅ 已实现

**Agent 飞书配置字段：**

| 字段 | 说明 | 示例 |
|------|------|------|
| `feishuAppId` | 飞书应用 ID | `cli_xxx` |
| `feishuAppSecret` | 飞书应用密钥 | `xxx` |
| `feishuVerificationToken` | 验证 Token | `xxx` |
| `feishuEncryptKey` | 加密密钥（可选） | `xxx` |
| `feishuWorkspace` | 飞书工作区域名 | `https://xxx.feishu.cn` |
| `feishuFolderToken` | 文档默认文件夹 Token | `Jx4Gf6yOGlermvdxIYTcmiBjnlb` |

### 13.5 消息类型支持 ✅ 已实现

| 消息类型 | 支持状态 | 说明 |
|----------|----------|------|
| 文本消息 | ✅ | 普通文字消息 |
| 富文本消息 | ✅ | 包含格式的消息 |
| 卡片消息 | ✅ | 交互式卡片 |
| 文档链接 | ✅ | 自动提取文档内容 |
| 图片消息 | ⏳ | 待实现 |
| 文件消息 | ⏳ | 待实现 |

### 13.6 群聊 @Mention 功能 ⏳ 部分实现

**功能说明：**

在飞书群聊场景中，机器人通过 @提及 的方式被唤醒，允许多个机器人共存于同一群聊。

| 场景 | 触发条件 | 当前状态 |
|------|---------|----------|
| **私聊** | 所有消息自动响应 | ✅ 已实现 |
| **群聊 @提及** | 仅响应 @了自己的消息 | ✅ 已实现 |
| **群聊无 @** | 不响应，避免干扰 | ✅ 已实现 |

**消息结构示例：**

```json
{
  "message": {
    "chat_type": "group",
    "content": "{\"text\":\"@_user_1 你好\"}",
    "mentions": [
      {
        "id": { "open_id": "cli_xxx" },
        "name": "UtenonBot",
        "key": "@_user_1"
      }
    ]
  }
}
```


### 13.7 关键词触发 Mention 功能 ✅ 已实现

**功能说明：**

在飞书群聊场景中，支持通过关键词触发自动 @ 指定用户的功能。当用户发送的消息包含特定关键词（如 `@@跟进`）时，Agent 回复会自动 @ 预配置的用户。

**配置结构：**

```typescript
interface FeishuMentionConfig {
  enabled: boolean;           // 是否启用
  keywords: string[];         // 触发关键词，如 ["@@跟进", "@@提醒"]
  userOpenIds?: string[];     // 用户 Open ID 列表（人类用户，格式：ou_xxx）
  botOpenIds?: string[];      // 机器人 Open ID 列表（机器人，格式：cli_xxx）
}
```

**前端配置界面：**

| 配置项 | 说明 |
|--------|------|
| 启用 Mention 功能 | 开关，控制是否启用关键词触发 |
| 触发关键词 | 逗号分隔的关键词列表，如 `@@跟进, @@提醒` |
| 用户 Open ID | 逗号分隔的用户 Open ID（人类用户），如 `ou_xxxxx, ou_yyyyy` |
| 机器人 Open ID | 逗号分隔的机器人 Open ID，如 `cli_xxxxx, cli_yyyyy` |

**工作流程：**

```
飞书群消息："@@跟进 帮我写个文案" @AgentA
    ↓
AgentA 检测到关键词 "@@跟进"
    ↓
剔除关键词，提取原始 Prompt："帮我写个文案"
    ↓
处理任务，生成回复
    ↓
在回复前添加 mention 文本：<at user_id="ou_xxx"></at>
    ↓
发送消息到飞书群（带 @ 用户）
```

**使用示例：**

```
用户发送: @@跟进 帮我写一份项目周报

Agent 回复:
<at user_id="ou_manager001"></at> <at user_id="ou_leader002"></at>

好的，我来帮你写一份项目周报...
```

**核心代码文件：**

| 文件 | 说明 |
|------|------|
| [connectors/feishu/types.ts](../backend/src/connectors/feishu/types.ts) | `FeishuMentionConfig` 类型定义 |
| [worker/feishu.handler.ts](../backend/src/worker/feishu.handler.ts) | 关键词检测和 mention 逻辑 |
| [frontend/src/pages/AgentPage.tsx](../frontend/src/pages/AgentPage.tsx) | Mention 配置表单 |

### 13.8 使用场景 ✅ 已实现

**场景 1：群聊智能助手**

```
用户 @Agent: 总结一下今天的会议记录
    │
    ▼
Agent 读取群里的飞书文档
    │
    ▼
生成摘要并发送卡片消息
```

**场景 2：私聊问答**

```
用户私聊 Agent: 帮我写一份项目计划
    │
    ▼
Agent 生成完整回复（>500字符）
    │
    ▼
自动创建飞书云文档
    │
    ▼
发送文档链接卡片
```

**场景 3：多群并行处理**

```
群A ──▶ Agent A ──┐
                  ├──▶ 任务队列 ──▶ Worker ──▶ 并行处理
群B ──▶ Agent B ──┘
```

### 13.9 核心代码文件

| 文件 | 说明 |
|------|------|
| [connectors/feishu/ws-client.ts](../backend/src/connectors/feishu/ws-client.ts) | WebSocket 客户端 |
| [connectors/feishu/client.ts](../backend/src/connectors/feishu/client.ts) | 飞书 API 客户端 |
| [connectors/feishu/bridge.ts](../backend/src/connectors/feishu/bridge.ts) | 消息桥梁 |
| [connectors/feishu/types.ts](../backend/src/connectors/feishu/types.ts) | 类型定义 |
| [worker/feishu.handler.ts](../backend/src/worker/feishu.handler.ts) | 飞书消息处理器 |

---

## 十四、版本历史

| 版本 | 日期 | 更新内容 |
|------|------|----------|
| 1.0.0 | 2026-02 | 初始版本，实现核心功能 |
| 1.1.0 | 2026-03 | 新增群聊 @Mention 功能设计 |
| 1.2.0 | 2026-03-03 | 新增关键词触发 Mention 功能（@@跟进 自动 @ 用户） |

---

## 十五、相关文档

- [项目启动说明](./project_startup.md)
- [Agent 集群架构设计](./agent_cluster_architecture.md)
- [技术选型文档](./tech_stack.md)
- [企业集成方案](./enterprise_integration.md)
