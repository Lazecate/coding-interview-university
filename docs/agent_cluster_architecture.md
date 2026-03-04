# Agent 集群架构设计文档

> 本文档记录 Agent 集群架构的语义定义、层级关系和协作模式的讨论结论。

---

## 一、核心概念层级关系

```
┌─────────────────────────────────────────────────────────────┐
│                    Agent Cluster (集群层)                    │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────────────┐   │
│  │              Agent Instance (实例层)                 │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐   │   │
│  │  │ Skill Agent │ │ Tool Agent  │ │ Chat Agent  │   │   │
│  │  └─────────────┘ └─────────────┘ └─────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              Capability Layer (能力层)              │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │              Skill (技能包)                  │   │   │
│  │  │  ┌─────────────────────────────────────┐   │   │   │
│  │  │  │         Workflow (工作流)           │   │   │   │
│  │  │  │  ┌─────────────────────────────┐   │   │   │   │
│  │  │  │  │  Step (步骤)                │   │   │   │   │
│  │  │  │  │  - Tool Call / Dialog / Text│   │   │   │   │
│  │  │  │  └─────────────────────────────┘   │   │   │   │
│  │  │  └─────────────────────────────────────┘   │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │              Tool (工具)                     │   │   │
│  │  │  - 纯函数执行，无LLM参与                      │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

---

## 二、Agent 类型与等级

### 2.1 等级划分

| 等级 | 类型 | 能力范围 | 自主性 | 典型场景 |
|------|------|----------|--------|----------|
| **L3** | Skill Agent | Skills + Tools + Dialog | 高 | 复杂任务编排、多步骤工作流 |
| **L2** | Tool Agent | Tools + Dialog | 中 | API调用、数据处理、文件操作 |
| **L1** | Chat Agent | Dialog only | 低 | 咨询问答、内容生成、翻译 |

### 2.2 补充维度

- **执行模式**：同步 / 异步 / 定时触发
- **交互模式**：主动式 / 响应式 / 混合式
- **协作能力**：独立执行 / 可委托子任务 / 可被委托

---

## 三、Skill 定义

### 3.1 概念说明

Skill 是一套框架清晰、内容可灵活定义的 SOP（标准作业程序）。每个 Skill 包含多个 Workflow 定义。

### 3.2 结构定义

```yaml
Skill:
  metadata:
    id: string
    name: string
    version: string
    description: string
    author: string
    tags: [string]
    
  config:
    input_schema: JSONSchema      # 输入参数定义
    output_schema: JSONSchema     # 输出格式定义
    timeout: number               # 超时设置
    retry_policy: RetryConfig     # 重试策略
    
  workflows:
    - id: string
      name: string
      trigger: TriggerCondition   # 触发条件
      steps: [Step]               # 步骤序列
      fallback: Workflow          # 失败回退
      
  resources:
    required_tools: [ToolRef]     # 依赖的工具
    required_skills: [SkillRef]   # 依赖的其他技能
    memory_requirement: number    # 内存需求
```

### 3.3 Workflow 与 Step

**Workflow**：完成一个原子化任务的步骤序列。

**Step 类型**：
- `tool_call`：调用工具
- `llm_call`：LLM推理
- `dialog`：与用户交互
- `condition`：条件分支
- `loop`：循环执行
- `parallel`：并行执行
- `transform`：数据转换

---

## 四、Tool 定义

### 4.1 概念说明

Tool 是完全不涉及 AIGC 或 LLM 的功能单元，包括：搜索、浏览网页、抓取网页数据、调用 API、运行脚本等。

### 4.2 分类

```
Tool Categories:
├── Data Tools (数据类)
│   ├── web_search        # 网络搜索
│   ├── web_fetch         # 网页抓取
│   ├── database_query    # 数据库查询
│   └── file_operations   # 文件读写
│
├── Compute Tools (计算类)
│   ├── code_executor     # 代码执行
│   ├── calculator        # 数学计算
│   └── data_transform    # 数据转换
│
├── Integration Tools (集成类)
│   ├── api_call          # API调用
│   ├── webhook_trigger   # Webhook触发
│   └── message_queue     # 消息队列
│
└── System Tools (系统类)
    ├── schedule          # 定时任务
    ├── notification      # 通知推送
    └── logging           # 日志记录
```

### 4.3 Tool 特性

| 特性 | 说明 |
|------|------|
| **幂等性** | 是否支持重复调用 |
| **副作用** | 读操作 / 写操作 |
| **权限要求** | 需要的权限级别 |
| **资源消耗** | CPU / 内存 / 网络 / 时间 |

---

## 五、Agent 组成架构

### 5.1 完整配置结构

```yaml
Agent:
  # ========== 后端配置 ==========
  backend:
    model:
      provider: string          # openai/anthropic/local
      model_id: string          # gpt-4/claude-3/etc
      parameters:               # 模型参数
        temperature: number
        max_tokens: number
        top_p: number
        
    api:
      endpoint: string
      auth_method: string       # api_key/oauth/jwt
      rate_limit: RateLimitConfig
      retry_policy: RetryConfig
      
    streaming:
      enabled: boolean
      chunk_handler: string     # 处理函数引用
      
  # ========== 能力定义 ==========
  capabilities:
    type: enum                  # skill/tool/chat
    allowed_skills: [string]    # 可用技能列表
    allowed_tools: [string]     # 可用工具列表
    permission_level: number    # 权限等级
    
    constraints:                # 约束条件
      max_iterations: number
      max_tokens_per_turn: number
      forbidden_actions: [string]
      
  # ========== 前端配置 ==========
  frontend:
    ui_type: enum               # chatbox/input_only/api/autonomous
    interaction_mode: enum      # sync/async/streaming
    
    style:
      language: string          # zh-CN/en-US
      tone: string              # formal/casual/technical
      response_format: string   # markdown/plain_text/structured
      
    ux:
      show_thinking: boolean    # 显示思考过程
      show_tool_calls: boolean  # 显示工具调用
      allow_interruption: boolean
      
  # ========== 状态管理 ==========
  state:
    memory:
      type: enum                # short_term/long_term/none
      max_history: number
      persistence: boolean
      
    context:
      system_prompt: string
      user_context: object
      
  # ========== 监控配置 ==========
  observability:
    logging:
      level: string
      sensitive_fields: [string]
      
    metrics:
      enabled: boolean
      track_tokens: boolean
      track_latency: boolean
      
    tracing:
      enabled: boolean
      sample_rate: number
```

### 5.2 配置优先级

```
优先级（从高到低）:
1. 运行时用户临时调整
2. 会话级配置
3. Agent实例配置
4. Agent类型默认配置
5. 全局默认配置
```

---

## 六、Agent 协作模式

### 6.1 协作模式概述

协作模式定义多个 Agent 之间的关系和交互方式，解决以下问题：

| 问题 | 单Agent局限 | 协作解决方案 |
|------|-------------|--------------|
| **能力组合** | 一个Agent无法同时精通所有领域 | 让专业Agent各司其职 |
| **任务复杂度** | 复杂任务难以一步完成 | 分解给多个Agent协同处理 |
| **资源效率** | 高能力Agent成本高 | 简单任务用低等级Agent |
| **容错性** | 单点失败风险 | 多Agent互为备份 |

### 6.2 四种协作模式

#### 6.2.1 委托模式 (Delegate)

**关系定义**：父子层级关系，父Agent负责任务分解和结果整合。

```
场景：用户请求"帮我分析竞品并生成报告"

┌─────────────────────────────────────────────────────────┐
│                  Skill Agent (父)                       │
│  任务：理解需求、分解任务、整合结果                        │
└─────────────────────┬───────────────────────────────────┘
                      │ 委托子任务
        ┌─────────────┼─────────────┐
        ↓             ↓             ↓
┌───────────┐  ┌───────────┐  ┌───────────┐
│Tool Agent │  │Tool Agent │  │Chat Agent │
│ 任务：搜索 │  │ 任务：抓取 │  │ 任务：撰写 │
│ 竞品信息  │  │ 网页数据  │  │ 分析报告  │
└───────────┘  └───────────┘  └───────────┘
        │             │             │
        └─────────────┴─────────────┘
                      ↓
              结果汇总给父Agent
```

**价值**：
- 父Agent用更强的模型做决策
- 子Agent可以用更便宜的模型执行具体任务
- 成本优化 + 能力分层

#### 6.2.2 协商模式 (Negotiate)

**关系定义**：平级关系，Agent之间交换信息、互相补充。

```
场景：用户问"这个代码有什么问题？"

┌─────────────────┐         ┌─────────────────┐
│  Code Review    │ ←─────→ │  Security Scan  │
│    Agent        │  交换    │    Agent        │
│ 发现：逻辑问题  │  发现    │ 发现：SQL注入   │
└─────────────────┘         └─────────────────┘
        ↑                           ↑
        └───────────┬───────────────┘
                    ↓
            综合两方意见给用户
```

**价值**：
- 不同视角的Agent互相补充
- 避免单一视角的盲区
- 类似"专家会诊"

#### 6.2.3 竞争模式 (Compete)

**关系定义**：平级关系，多个Agent独立处理同一任务，选择最优结果。

```
场景：用户请求"帮我写一段营销文案"

┌─────────────────┐
│ Marketing Agent │ ──→ 文案A
└─────────────────┘
┌─────────────────┐
│ Creative Agent  │ ──→ 文案B
└─────────────────┘
┌─────────────────┐
│  Brand Agent    │ ──→ 文案C
└─────────────────┘
        ↓
┌─────────────────┐
│ Evaluator Agent │ ──→ 评分选择最佳
└─────────────────┘
```

**价值**：
- 提高输出质量（多选一）
- 增加创意多样性
- 适合主观性强的任务

#### 6.2.4 管道模式 (Pipeline)✅部分实现

**关系定义**：顺序依赖关系，前一个的输出是后一个的输入。

```
场景：用户请求"把这篇英文论文翻译成中文并总结"

输入: 英文论文
  ↓
┌─────────────────┐
│ Translator Agent│ ──→ 中文论文
└─────────────────┘
  ↓
┌─────────────────┐
│ Summarizer Agent│ ──→ 中文摘要
└─────────────────┘
  ↓
┌─────────────────┐
│ Formatter Agent │ ──→ 格式化输出
└─────────────────┘
  ↓
输出: 最终结果
```

**价值**：
- 每个Agent专注一个环节
- 职责单一，易于调试和优化
- 类似工厂流水线

### 6.3 协作模式配置

```yaml
collaboration:
  mode: delegate  # delegate/negotiate/compete/pipeline
  
  participants:
    - agent_id: agent_parent
      role: coordinator
      model: gpt-4
      
    - agent_id: agent_child_1
      role: worker
      model: gpt-3.5-turbo
      capabilities: [web_search]
      
    - agent_id: agent_child_2
      role: worker
      model: gpt-3.5-turbo
      capabilities: [code_execution]
      
  routing:
    strategy: round_robin  # 任务分配策略
    fallback: retry_other  # 失败处理
    
  communication:
    protocol: message_queue  # 消息传递方式
    timeout: 30s
    retry: 3
```

### 6.4 协作模式价值总结

| 价值点 | 说明 |
|--------|------|
| **成本优化** | 复杂决策用贵模型，简单执行用便宜模型 |
| **能力扩展** | 组合多个专业Agent解决复杂问题 |
| **质量提升** | 多Agent交叉验证，减少错误 |
| **可维护性** | 每个Agent职责单一，易于调试升级 |
| **弹性扩展** | 可以动态增减Agent数量 |

---

## 七、生命周期管理

```
Agent Lifecycle:
┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐
│ Created  │ → │ Active   │ → │ Suspended│ → │ Terminated│
└──────────┘   └──────────┘   └──────────┘   └──────────┘
                    ↓
              ┌──────────┐
              │  Error   │
              └──────────┘
```

---

## 八、权限与安全模型

| 维度 | 说明 |
|------|------|
| **数据隔离** | 不同Agent的数据访问边界 |
| **操作审计** | 所有tool调用的日志记录 |
| **速率限制** | 防止资源滥用 |
| **敏感信息** | API Key等密钥的加密存储 |

---

## 九、Skill 编排引擎

### 9.1 核心职责

```
┌─────────────────────────────────────────────────────────────────┐
│                    Skill Orchestration Engine                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐            │
│  │   Parser    │  │  Scheduler  │  │  Executor   │            │
│  │  解析Workflow│  │  调度Step   │  │  执行Step   │            │
│  └─────────────┘  └─────────────┘  └─────────────┘            │
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐            │
│  │State Manager│  │Error Handler│  │  Monitor    │            │
│  │  状态管理   │  │  错误处理   │  │  监控日志   │            │
│  └─────────────┘  └─────────────┘  └─────────────┘            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

| 模块 | 职责 |
|------|------|
| **Parser** | 解析 Workflow 定义，构建执行图 |
| **Scheduler** | 决定 Step 执行顺序，处理依赖关系 |
| **Executor** | 实际执行各类 Step（tool_call/llm_call/dialog等） |
| **State Manager** | 管理执行状态，支持暂停/恢复 |
| **Error Handler** | 异常捕获、重试、回退 |
| **Monitor** | 执行追踪、日志记录、性能监控 |

### 9.2 执行引擎实现方案

**采用分层组合方案**：

```
┌─────────────────────────────────────────────────────────────┐
│                    Orchestration Engine                      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   ┌─────────────────────────────────────────────────────┐  │
│   │              DAG Layer (工作流层)                    │  │
│   │  - 描述Step之间的依赖关系                            │  │
│   │  - 支持并行执行识别                                  │  │
│   │  - 拓扑排序确定执行顺序                              │  │
│   └─────────────────────────────────────────────────────┘  │
│                           ↓                                 │
│   ┌─────────────────────────────────────────────────────┐  │
│   │           State Machine Layer (执行层)               │  │
│   │  - 管理单个Step的执行状态                            │  │
│   │  - 处理状态转换：pending→running→completed/failed   │  │
│   │  - 支持暂停/恢复/重试                                │  │
│   └─────────────────────────────────────────────────────┘  │
│                           ↓                                 │
│   ┌─────────────────────────────────────────────────────┐  │
│   │            Actor Layer (分布式层，可选)              │  │
│   │  - 跨进程/跨机器的Step执行                           │  │
│   │  - 消息驱动的任务分发                                │  │
│   │  - 适用于大规模集群部署                              │  │
│   └─────────────────────────────────────────────────────┘  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**各层职责**：

| 层级 | 技术 | 适用场景 | 是否必须 |
|------|------|----------|----------|
| **DAG Layer** | 有向无环图 | 所有Workflow，处理依赖关系 | ✅ 必须 |
| **State Machine Layer** | 状态机 | 所有Step执行，状态管理 | ✅ 必须 |
| **Actor Layer** | Actor模型 | 分布式部署、大规模并发 | ⚪ 可选 |

### 9.3 Step 执行器类型

```yaml
StepExecutorTypes:
  
  tool_call:
    description: "调用外部工具"
    input: tool_name, parameters
    output: tool_result
    example:
      type: tool_call
      tool: web_search
      parameters:
        query: "${variables.search_query}"
      output_variable: search_results
      
  llm_call:
    description: "调用LLM进行推理"
    input: prompt, model_config
    output: llm_response
    example:
      type: llm_call
      prompt: "分析以下数据：${variables.data}"
      model:
        temperature: 0.7
      output_variable: analysis_result
      
  dialog:
    description: "与用户交互获取输入"
    input: message, options
    output: user_response
    example:
      type: dialog
      message: "请确认是否继续？"
      options: [确认, 取消]
      output_variable: user_choice
      
  condition:
    description: "条件分支"
    input: expression
    output: branch_selection
    example:
      type: condition
      expression: "${variables.count} > 10"
      branches:
        true: [step_large_batch]
        false: [step_small_batch]
        
  loop:
    description: "循环执行"
    input: iterator, steps
    output: aggregated_results
    example:
      type: loop
      iterator: "${variables.items}"
      variable_name: item
      steps: [process_item]
      
  parallel:
    description: "并行执行多个Step"
    input: steps[]
    output: merged_results
    example:
      type: parallel
      steps:
        - step_search_web
        - step_search_database
      merge_strategy: combine_results
      
  transform:
    description: "数据转换"
    input: data, transformation
    output: transformed_data
    example:
      type: transform
      input: "${variables.raw_data}"
      transformation: "json_path: $.items[*].name"
      output_variable: extracted_names
```

### 9.4 变量与上下文管理

#### 9.4.1 变量作用域

```
Variable Scopes:
├── Global Scope (全局作用域)
│   └── 整个Skill执行期间有效
│
├── Workflow Scope (工作流作用域)
│   └── 当前Workflow内有效
│
├── Loop Scope (循环作用域)
│   └── 循环迭代内有效
│
└── Step Scope (步骤作用域)
    └── 当前Step内有效
```

#### 9.4.2 变量引用语法

```yaml
variable_references:
  simple: "${variables.name}"
  nested: "${variables.user.profile.email}"
  expression: "${variables.count * 2}"
  conditional: "${variables.status == 'active' ? 'yes' : 'no'}"
  function: "${formatDate(variables.timestamp)}"
```

#### 9.4.3 执行上下文结构

```yaml
ExecutionContext:
  skill_id: string
  workflow_id: string
  execution_id: string
  
  input: object                    # 初始输入
  
  variables:                       # 变量池
    global: {}
    workflow: {}
    local: {}
    
  execution_history:               # 执行历史
    - step_id: string
      status: success/failed/skipped
      started_at: timestamp
      ended_at: timestamp
      input: object
      output: object
      error: string
      
  state:                           # 当前状态
    current_step: string
    status: running/paused/completed/failed
    checkpoint: object             # 检查点数据
```

### 9.5 调度策略

#### 9.5.1 顺序调度（默认）

```
Step A → Step B → Step C → Step D
```

#### 9.5.2 条件分支调度

```
         ┌─ [condition=true] → Step B → Step D
Step A ──┤
         └─ [condition=false] → Step C → Step D
```

#### 9.5.3 并行调度

```
         ┌─ Step B ─┐
Step A ──┼─ Step C ─┼─ Step E
         └─ Step D ─┘
```

#### 9.5.4 循环调度

```
Step A → [Loop: Step B × N] → Step C
```

### 9.6 状态存储方案

**采用混合方案，根据状态特性选择存储**：

```
┌─────────────────────────────────────────────────────────────┐
│                      State Storage                           │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   ┌─────────────────┐         ┌─────────────────┐         │
│   │     Redis       │         │    Database     │         │
│   │   (热数据)       │         │    (冷数据)      │         │
│   ├─────────────────┤         ├─────────────────┤         │
│   │ - 执行中状态     │         │ - 完成的执行历史 │         │
│   │ - 变量缓存       │         │ - 审计日志       │         │
│   │ - 分布式锁       │         │ - 用户配置       │         │
│   │ - 检查点数据     │         │ - Skill定义      │         │
│   │ - 会话状态       │         │ - 持久化变量     │         │
│   └─────────────────┘         └─────────────────┘         │
│           ↑                             ↑                   │
│           │         ┌─────────────────┐│                   │
│           └─────────│  Storage Router │───────────────────┘│
│                     │   (路由决策)     │                    │
│                     └─────────────────┘                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**存储路由规则**：

```yaml
StorageRouter:
  rules:
    - condition: "state.status == 'running'"
      storage: redis
      ttl: 3600
      
    - condition: "state.status == 'completed' or state.status == 'failed'"
      storage: database
      archive: true
      
    - condition: "data.type == 'skill_definition'"
      storage: database
      cache: redis
      
    - condition: "data.type == 'user_session'"
      storage: redis
      ttl: 1800
```

### 9.7 并行执行控制

**采用协程优先 + 线程池补充，统一资源管理**：

```
┌─────────────────────────────────────────────────────────────┐
│                  Parallel Execution Control                  │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   ┌─────────────────────────────────────────────────────┐  │
│   │              Resource Manager (资源管理器)           │  │
│   │  - 统一资源配额管理                                  │  │
│   │  - 优先级队列                                        │  │
│   │  - 资源隔离（按Agent/按Skill/按用户）                │  │
│   └─────────────────────────────────────────────────────┘  │
│                           ↓                                 │
│   ┌─────────────────────────────────────────────────────┐  │
│   │               Executor Pool (执行池)                 │  │
│   │                                                     │  │
│   │   ┌─────────────┐         ┌─────────────┐          │  │
│   │   │  Coroutine  │         │ Thread Pool │          │  │
│   │   │   Pool      │         │  (CPU密集)  │          │  │
│   │   │  (IO密集)   │         │             │          │  │
│   │   │             │         │             │          │  │
│   │   │ - API调用   │         │ - 数据处理  │          │  │
│   │   │ - 文件IO    │         │ - 计算任务  │          │  │
│   │   │ - 网络请求  │         │ - 脚本执行  │          │  │
│   │   └─────────────┘         └─────────────┘          │  │
│   │                                                     │  │
│   └─────────────────────────────────────────────────────┘  │
│                           ↓                                 │
│   ┌─────────────────────────────────────────────────────┐  │
│   │              Deadlock Detector (死锁检测)            │  │
│   │  - 依赖图循环检测                                    │  │
│   │  - 超时强制释放                                      │  │
│   │  - 资源等待图监控                                    │  │
│   └─────────────────────────────────────────────────────┘  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**执行策略**：

```yaml
ExecutionStrategy:
  default: coroutine              # 默认使用协程
  
  routing:
    - task_type: [api_call, web_fetch, file_io]
      executor: coroutine
      max_concurrent: 100
      
    - task_type: [code_execution, data_transform, calculation]
      executor: thread_pool
      max_concurrent: 10
      
  resource_isolation:
    by_agent:
      max_concurrent: 20
      max_memory: 256MB
      
    by_skill:
      max_concurrent: 50
      
    by_user:
      max_concurrent: 10
      
  deadlock_detection:
    enabled: true
    check_interval: 5s
    timeout_threshold: 60s
    auto_recovery: true
```

### 9.8 错误处理机制

#### 9.8.1 重试策略

```yaml
RetryPolicy:
  max_retries: 3
  backoff:
    type: exponential            # fixed/exponential/linear
    initial_delay: 1s
    max_delay: 30s
    multiplier: 2
    
  retry_on:                      # 重试条件
    - timeout
    - rate_limit
    - server_error
    
  skip_on:                       # 跳过条件
    - invalid_input
    - permission_denied
```

#### 9.8.2 回退机制

```yaml
FallbackStrategy:
  on_failure:
    - action: retry              # 先重试
      max_attempts: 2
      
    - action: use_default        # 使用默认值
      default_value: {}
      
    - action: switch_workflow    # 切换到备用workflow
      fallback_workflow: backup_flow
      
    - action: notify_user        # 通知用户
      message: "执行失败，请手动处理"
      
    - action: rollback           # 回滚已执行的步骤
      steps: all
```

#### 9.8.3 断点续传

```yaml
Checkpoint:
  enabled: true
  interval: 10s                  # 检查点间隔
  storage: redis                 # 存储位置
  
  on_resume:
    strategy: from_checkpoint    # from_start/from_checkpoint/from_step
    validate_state: true         # 验证状态一致性
```

### 9.9 执行状态机

```
                    ┌──────────────┐
                    │   Pending    │
                    └──────┬───────┘
                           │ start
                           ↓
                    ┌──────────────┐
           ┌───────│   Running    │───────┐
           │       └──────┬───────┘       │
           │              │               │
    pause  │         complete        error│
           ↓              │               ↓
    ┌──────────────┐      │        ┌──────────────┐
    │   Paused     │      │        │    Failed    │
    └──────┬───────┘      │        └──────┬───────┘
           │              │               │
    resume │              │          retry│
           ↓              ↓               ↓
    ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
    │   Running    │ │  Completed   │ │   Running    │
    └──────────────┘ └──────────────┘ └──────────────┘
```

### 9.10 监控与可观测性

#### 9.10.1 执行追踪

```yaml
ExecutionTrace:
  trace_id: string
  parent_trace_id: string        # 支持嵌套调用
  
  spans:
    - span_id: string
      step_id: string
      start_time: timestamp
      end_time: timestamp
      duration_ms: number
      status: string
      attributes: object
      
  metrics:
    total_duration_ms: number
    step_count: number
    retry_count: number
    token_usage: number
```

#### 9.10.2 日志记录

```yaml
LogEntry:
  timestamp: timestamp
  level: debug/info/warn/error
  execution_id: string
  step_id: string
  message: string
  context: object
  sensitive: boolean             # 是否包含敏感信息
```

### 9.11 编排引擎配置

```yaml
OrchestrationEngine:
  execution:
    timeout: 300s                # 全局超时
    step_timeout: 60s            # 单步超时
    max_parallel_steps: 5        # 最大并行数
    
  state:
    storage: redis               # 状态存储
    ttl: 86400s                  # 状态过期时间
    checkpoint_enabled: true
    
  error_handling:
    default_retry_policy: RetryPolicy
    default_fallback: FallbackStrategy
    
  monitoring:
    logging_level: info
    tracing_enabled: true
    metrics_enabled: true
    
  resource_limits:
    max_memory: 512MB
    max_cpu: 2
    max_tokens_per_execution: 100000
```

### 9.12 决策总结

| 讨论点 | 决策 | 理由 |
|--------|------|------|
| **执行引擎** | DAG + 状态机（必须）+ Actor（可选） | 分层设计，核心稳定，扩展灵活 |
| **状态存储** | Redis + 数据库混合 | 热数据高性能，冷数据持久化 |
| **并行控制** | 协程优先 + 线程池补充 | IO密集用协程，CPU密集用线程 |
| **资源隔离** | 多维度隔离（Agent/Skill/用户） | 防止资源竞争和滥用 |
| **死锁检测** | 自动检测 + 强制恢复 | 保证系统稳定性 |

---

## 十、Tool 注册与发现

### 10.1 核心定位

```
┌─────────────────────────────────────────────────────────────┐
│                    Tool 与 Agent 的关系                      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   Tool 是 Agent 的能力扩展，从属于 Agent 配置                 │
│                                                             │
│   ┌─────────────────────────────────────────────────────┐  │
│   │                    Agent                            │  │
│   │  ┌─────────────────────────────────────────────┐   │  │
│   │  │            allowed_tools: [                 │   │  │
│   │  │              tool_a,                        │   │  │
│   │  │              tool_b,                        │   │  │
│   │  │              tool_c                         │   │  │
│   │  │            ]                                │   │  │
│   │  └─────────────────────────────────────────────┘   │  │
│   └─────────────────────────────────────────────────────┘  │
│                                                             │
│   动态加载目的：新增工具后，无需重启系统即可让指定Agent使用      │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 10.2 简化架构

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      Tool Registry (精简版)                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │                    Tool Registry Store                             │ │
│  │  - 工具定义存储                                                    │ │
│  │  - 工具实例缓存                                                    │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                    ↓                                    │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │                    Tool Loader                                     │ │
│  │  - 加载工具                                                        │ │
│  │  - 验证工具                                                        │ │
│  │  - 缓存实例                                                        │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                    ↓                                    │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │                    Agent Tool Binding                              │ │
│  │  - Agent 配置中的 allowed_tools                                    │ │
│  │  - 运行时工具访问验证                                              │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 10.3 Tool 定义规范

#### 10.3.1 基础定义

```yaml
ToolDefinition:
  id: string                      # 工具唯一标识
  name: string                    # 工具名称
  version: string                 # 版本号
  description: string             # 功能描述
  
  category: enum                  # 分类：data/compute/integration/system
  tags: [string]                  # 标签
  
  input_schema: JSONSchema        # 输入参数定义
  output_schema: JSONSchema       # 输出结果定义
  
  execution:
    type: enum                    # builtin/plugin/remote
    entrypoint: string            # 入口
    runtime: string               # python/nodejs/etc
    timeout: number               # 超时时间（秒）
    
  permissions:
    network: boolean              # 是否需要网络
    filesystem: [string]          # 文件系统访问路径
    env_vars: [string]            # 需要的环境变量
```

#### 10.3.2 示例

```yaml
id: web_search
name: Web Search
version: 1.0.0
description: 在互联网上搜索信息
category: data
tags: [search, web]

input_schema:
  type: object
  required: [query]
  properties:
    query:
      type: string
      description: 搜索关键词
    max_results:
      type: integer
      default: 10

output_schema:
  type: object
  properties:
    results:
      type: array
      items:
        type: object
        properties:
          title: string
          url: string
          snippet: string

execution:
  type: builtin
  entrypoint: tools.web_search.execute
  runtime: python
  timeout: 30

permissions:
  network: true
  env_vars: [SEARCH_API_KEY]
```

### 10.4 工具注册流程

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Tool Registration Flow                            │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│   1. 定义工具                                                            │
│      ┌─────────────┐                                                   │
│      │ tool.yaml   │                                                   │
│      └──────┬──────┘                                                   │
│             ↓                                                           │
│   2. 注册到 Registry                                                     │
│      ┌─────────────┐                                                   │
│      │   Register  │  - 验证定义格式                                    │
│      │   Tool      │  - 存储到 Registry Store                           │
│      └──────┬──────┘  - 预加载（可选）                                   │
│             ↓                                                           │
│   3. 配置 Agent 绑定                                                     │
│      ┌─────────────┐                                                   │
│      │ Update Agent│  - 在 Agent 配置中添加 allowed_tools               │
│      │ Config      │                                                   │
│      └──────┬──────┘                                                   │
│             ↓                                                           │
│   4. 动态生效                                                            │
│      ┌─────────────┐                                                   │
│      │   Ready     │  - Agent 立即可用新工具，无需重启                   │
│      └─────────────┘                                                   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 10.5 动态加载机制

#### 10.5.1 加载时机

```yaml
LoadStrategy:
  # 启动时预加载
  preload:
    enabled: true
    tools: [builtin_tools]        # 内置工具预加载
    
  # 首次调用时加载
  lazy_load:
    enabled: true
    cache_after_load: true        # 加载后缓存
    
  # 热更新
  hot_reload:
    enabled: true
    watch_config: true            # 监听配置变更
    auto_reload: true             # 自动重新加载
```

#### 10.5.2 加载流程

```
Agent 调用工具
      │
      ↓
┌─────────────────┐
│ 检查 Agent 是否 │
│ 有权限使用该工具 │
└────────┬────────┘
         │
    有权限 ↓     无权限 → 拒绝调用
         │
┌─────────────────┐
│ 检查工具是否已  │
│ 加载到内存      │
└────────┬────────┘
         │
   未加载 ↓     已加载 → 直接执行
         │
┌─────────────────┐
│ 加载工具        │
│ - 验证定义      │
│ - 初始化实例    │
│ - 缓存         │
└────────┬────────┘
         ↓
┌─────────────────┐
│ 执行工具        │
└─────────────────┘
```

#### 10.5.3 热更新机制

```yaml
HotReload:
  # 配置变更监听
  config_watcher:
    source: database              # database/file
    poll_interval: 5s             # 轮询间隔
    
  # 变更处理
  on_change:
    - action: reload_tool         # 重新加载工具
      conditions:
        - tool_definition_changed
        
    - action: update_binding      # 更新绑定关系
      conditions:
        - agent_allowed_tools_changed
        
  # 优雅处理
  graceful:
    wait_running_tasks: true      # 等待运行中任务完成
    timeout: 30s
```

### 10.6 Agent 工具绑定

#### 10.6.1 配置方式

```yaml
Agent:
  id: agent_001
  name: Data Analysis Agent
  
  capabilities:
    type: tool                    # Tool Agent
    
    allowed_tools:                # 该 Agent 可用的工具列表
      - web_search
      - database_query
      - data_transform
      - chart_generator
      
    tool_permissions:             # 工具级别的权限覆盖
      web_search:
        max_results: 50           # 限制最大结果数
      database_query:
        allowed_tables: [users, orders]
```

#### 10.6.2 运行时验证

```yaml
RuntimeValidation:
  # 调用前验证
  before_call:
    - check_tool_allowed          # 检查工具是否在 allowed_tools 中
    - check_tool_loaded           # 检查工具是否已加载
    - check_permissions           # 检查权限约束
    
  # 调用后处理
  after_call:
    - log_execution               # 记录执行日志
    - update_metrics              # 更新指标
```

### 10.7 工具存储

#### 10.7.1 存储结构

```yaml
ToolStorage:
  # 工具定义存储
  definitions:
    backend: database             # 数据库存储
    cache: redis                  # Redis缓存
    
  # 工具实例缓存
  instances:
    backend: memory               # 内存缓存
    max_instances: 100            # 最大缓存实例数
    eviction: lru                 # 淘汰策略
    
  # 配置存储
  bindings:
    backend: database             # Agent-Tool绑定关系存储
```

#### 10.7.2 数据模型

```yaml
DataModel:
  tools:
    - id: PRIMARY_KEY
    - name: string
    - version: string
    - definition: JSON
    - status: enum                # active/disabled
    - created_at: timestamp
    - updated_at: timestamp
    
  agent_tool_bindings:
    - agent_id: FOREIGN_KEY
    - tool_id: FOREIGN_KEY
    - permissions: JSON           # 工具级别权限覆盖
    - enabled: boolean
```

### 10.8 执行类型

```yaml
ExecutionTypes:
  
  builtin:
    description: "内置工具，随系统启动"
    isolation: none
    load: startup
    examples: [calculator, text_transform]
    
  plugin:
    description: "插件工具，动态加载"
    isolation: process            # 进程隔离
    load: on_demand
    examples: [web_search, pdf_generator]
    
  remote:
    description: "远程工具，API调用"
    isolation: network
    load: always_ready
    examples: [external_api, cloud_service]
```

### 10.9 监控与日志

#### 10.9.1 执行日志

```yaml
ExecutionLog:
  timestamp: timestamp
  agent_id: string
  tool_id: string
  input: object
  output: object
  duration_ms: number
  status: success/failed
  error: string
```

#### 10.9.2 关键指标

```yaml
Metrics:
  - tool_invocations_total        # 调用次数
  - tool_errors_total             # 错误次数
  - tool_latency_seconds          # 延迟
  - tool_load_duration            # 加载耗时
```

### 10.10 决策总结

| 讨论点 | 决策 | 理由 |
|--------|------|------|
| **工具归属** | 从属于Agent配置 | 工具是Agent的能力扩展 |
| **注册机制** | 简单注册+配置绑定 | 无需市场、发布流程 |
| **动态加载** | 热更新+懒加载 | 无需重启即可使用新工具 |
| **权限控制** | Agent级别的allowed_tools | 只能使用配置中指定的工具 |
| **存储方案** | 数据库+Redis缓存 | 简单可靠 |

---

## 十一、配置存储方案

### 11.1 存储维度分析

按照三个维度构建分类模型：

```
                        ┌─────────────────────────────────────┐
                        │          使用场景维度                │
                        │    Agent交互 ←──────→ 用户呈现      │
                        └─────────────────────────────────────┘
                                       ↑
                                       │
┌─────────────────────┐    ┌─────────────────────────────────────┐
│    时效性维度        │    │          生命周期维度                │
│  动态 ←──────→ 静态  │    │    短期记忆 ←──────→ 长期记忆       │
└─────────────────────┘    └─────────────────────────────────────┘
```

### 11.2 按维度分类的数据类型

#### 11.2.1 按时效性划分

| 类型 | 动态（运行时变更） | 静态（预定义配置） |
|------|-------------------|-------------------|
| **Agent配置** | 临时参数调整、运行时状态 | Agent定义、能力配置 |
| **Skill定义** | 执行时的变量绑定 | Skill结构、Workflow定义 |
| **Tool定义** | 执行参数 | Tool元数据、接口定义 |
| **执行状态** | 当前执行进度、变量值 | - |
| **用户数据** | 会话偏好、临时输入 | 用户配置、历史记录 |

#### 11.2.2 按生命周期划分

| 类型 | 短期记忆（会话级） | 长期记忆（持久化） |
|------|-------------------|-------------------|
| **上下文** | 当前对话上下文 | 用户画像、偏好设置 |
| **执行数据** | 当前执行状态、变量 | 执行历史、审计日志 |
| **缓存** | 临时计算结果 | 预加载的配置缓存 |
| **会话** | 会话状态、临时变量 | 会话历史归档 |

#### 11.2.3 按使用场景划分

| 类型 | Agent交互用 | 用户呈现用 |
|------|------------|-----------|
| **配置** | Agent读取的能力定义 | 用户查看/编辑配置 |
| **状态** | Agent执行时的状态同步 | 用户查看执行进度 |
| **结果** | 中间结果传递给下游 | 最终结果展示给用户 |
| **日志** | 调试、错误追踪 | 用户查看历史记录 |

### 11.3 存储方案矩阵

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           配置存储方案矩阵                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ 静态 + 长期 + Agent交互                                               │   │
│  │ 存储：数据库 / 文件(YAML/JSON)                                        │   │
│  │ 内容：Agent定义、Skill定义、Tool定义                                  │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ 静态 + 长期 + 用户呈现                                                │   │
│  │ 存储：数据库                                                          │   │
│  │ 内容：用户配置、权限设置、历史记录                                    │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ 动态 + 短期 + Agent交互                                               │   │
│  │ 存储：内存 / Redis                                                    │   │
│  │ 内容：执行状态、变量池、会话上下文                                    │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ 动态 + 短期 + 用户呈现                                                │   │
│  │ 存储：内存 / WebSocket                                                │   │
│  │ 内容：实时进度、流式输出                                              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ 动态 + 长期 + Agent交互                                               │   │
│  │ 存储：数据库 + Redis缓存                                              │   │
│  │ 内容：用户偏好、Agent学习到的知识                                    │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 11.4 具体存储方案

#### 11.4.1 静态配置存储

```yaml
StaticConfigStorage:
  # 存储介质
  primary: file                  # YAML/JSON文件
  backup: database               # 数据库备份
  
  # 文件结构
  structure:
    config/
    ├── agents/
    │   ├── agent_chat.yaml      # Chat Agent 配置
    │   ├── agent_tool.yaml      # Tool Agent 配置
    │   └── agent_skill.yaml     # Skill Agent 配置
    ├── skills/
    │   ├── competitive_analysis.yaml
    │   └── report_generation.yaml
    ├── tools/
    │   ├── web_search.yaml
    │   └── database_query.yaml
    └── global.yaml              # 全局配置
    
  # 加载策略
  loading:
    startup: true                # 启动时加载
    hot_reload: true             # 支持热更新
    cache: redis                 # 加载后缓存到Redis
```

#### 11.4.2 动态状态存储

```yaml
DynamicStateStorage:
  # 存储介质
  primary: redis                 # Redis主存储
  fallback: memory               # 内存备用
  
  # 数据结构
  keys:
    # 执行状态
    - pattern: "execution:{execution_id}:state"
      ttl: 3600                  # 1小时过期
      
    # 变量池
    - pattern: "execution:{execution_id}:variables"
      ttl: 3600
      
    # 会话上下文
    - pattern: "session:{session_id}:context"
      ttl: 1800                  # 30分钟过期
      
    # 用户临时偏好
    - pattern: "user:{user_id}:temp_prefs"
      ttl: 86400                 # 1天过期
```

#### 11.4.3 长期数据存储

```yaml
PersistentStorage:
  # 存储介质
  primary: database              # 关系型数据库
  
  # 数据模型
  tables:
    # 用户相关
    users:
      - id: PRIMARY_KEY
      - name: string
      - preferences: JSON
      - created_at: timestamp
      
    # 执行历史
    execution_history:
      - id: PRIMARY_KEY
      - agent_id: FOREIGN_KEY
      - skill_id: string
      - input: JSON
      - output: JSON
      - status: enum
      - duration_ms: integer
      - created_at: timestamp
      
    # 会话历史
    session_history:
      - id: PRIMARY_KEY
      - user_id: FOREIGN_KEY
      - agent_id: FOREIGN_KEY
      - messages: JSON
      - created_at: timestamp
      
    # 审计日志
    audit_logs:
      - id: PRIMARY_KEY
      - agent_id: string
      - action: string
      - details: JSON
      - created_at: timestamp
```

#### 11.4.4 实时数据传输

```yaml
RealtimeTransmission:
  # 用户呈现的实时数据
  protocol: WebSocket            # WebSocket推送
  
  channels:
    # 执行进度
    - event: "execution.progress"
      data: { step_id, progress, message }
      
    # 流式输出
    - event: "execution.streaming"
      data: { chunk, is_final }
      
    # 状态变化
    - event: "agent.status_changed"
      data: { agent_id, old_status, new_status }
```

### 11.5 存储架构图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           配置存储架构                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                        Config Layer (配置层)                         │   │
│  │                                                                     │   │
│  │   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐            │   │
│  │   │   YAML/JSON │   │   Database  │   │    Cache    │            │   │
│  │   │   Files     │   │   (备份)    │   │   (Redis)   │            │   │
│  │   │             │   │             │   │             │            │   │
│  │   │ Agent定义   │   │ 用户配置    │   │ 配置缓存    │            │   │
│  │   │ Skill定义   │   │ 权限设置    │   │             │            │   │
│  │   │ Tool定义    │   │             │   │             │            │   │
│  │   └─────────────┘   └─────────────┘   └─────────────┘            │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ↓ 读取                                   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                        Runtime Layer (运行时层)                      │   │
│  │                                                                     │   │
│  │   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐            │   │
│  │   │   Memory    │   │    Redis    │   │  Database   │            │   │
│  │   │             │   │             │   │             │            │   │
│  │   │ 当前执行    │   │ 执行状态    │   │ 执行历史    │            │   │
│  │   │ 变量池      │   │ 会话上下文  │   │ 会话历史    │            │   │
│  │   │ 临时缓存    │   │ 分布式锁    │   │ 审计日志    │            │   │
│  │   └─────────────┘   └─────────────┘   └─────────────┘            │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ↓ 推送                                   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      Presentation Layer (呈现层)                     │   │
│  │                                                                     │   │
│  │   ┌─────────────┐   ┌─────────────┐                               │   │
│  │   │  WebSocket  │   │    REST     │                               │   │
│  │   │             │   │    API      │                               │   │
│  │   │ 实时进度    │   │             │                               │   │
│  │   │ 流式输出    │   │ 历史查询    │                               │   │
│  │   │ 状态通知    │   │ 配置管理    │                               │   │
│  │   └─────────────┘   └─────────────┘                               │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 11.6 配置优先级与合并

```yaml
ConfigPriority:
  # 优先级从高到低
  layers:
    - name: runtime_override      # 运行时临时覆盖
      source: memory
      priority: 100
      
    - name: user_config           # 用户级配置
      source: database
      priority: 80
      
    - name: agent_instance        # Agent实例配置
      source: file
      priority: 60
      
    - name: agent_type_default    # Agent类型默认配置
      source: file
      priority: 40
      
    - name: global_default        # 全局默认配置
      source: file
      priority: 20
      
  # 合并策略
  merge_strategy: deep_merge      # 深度合并
```

### 11.7 决策总结

| 数据类型 | 时效性 | 生命周期 | 使用场景 | 存储方案 |
|----------|--------|----------|----------|----------|
| Agent/Skill/Tool定义 | 静态 | 长期 | Agent交互 | YAML文件 + 数据库备份 |
| 用户配置 | 静态 | 长期 | 用户呈现 | 数据库 |
| 执行状态 | 动态 | 短期 | Agent交互 | Redis |
| 会话上下文 | 动态 | 短期 | Agent交互 | Redis |
| 实时进度 | 动态 | 短期 | 用户呈现 | WebSocket |
| 执行历史 | 静态 | 长期 | 用户呈现 | 数据库 |
| 审计日志 | 静态 | 长期 | 用户呈现 | 数据库 |

---

## 十二、待讨论事项

- [ ] Agent 间通信协议：消息格式、事件机制（**延后**：先聚焦单Agent完善，后续根据实际需求确定）
- [x] ~~Skill 编排引擎：Workflow的执行调度~~
- [x] ~~Tool 注册与发现：动态加载机制~~
- [x] ~~配置存储方案：JSON/YAML/数据库~~
- [x] ~~前端适配层：不同UI类型的统一接口~~

---

## 十二、前端适配层

### 12.1 核心定位

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      前端适配层在架构中的位置                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌─────────────┐         ┌─────────────┐         ┌─────────────┐         │
│   │   用户界面   │ ←─────→ │  前端适配层  │ ←─────→ │  Agent后端  │         │
│   │  (多种类型)  │         │  (统一接口)  │         │  (核心逻辑)  │         │
│   └─────────────┘         └─────────────┘         └─────────────┘         │
│                                                                             │
│   用户界面类型：                                                             │
│   ├── Chatbox（对话框）     - 交互式对话                                     │
│   ├── Input Box（输入框）   - 单次输入                                       │
│   ├── API（无界面）         - 程序调用                                       │
│   └── Autonomous（自主）    - 后台服务                                       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

**核心价值**：
- 统一不同UI类型的交互接口
- 解耦前端展示与后端逻辑
- 支持多种前端技术栈
- 保证一致的用户体验

### 12.2 前端技术栈

#### 12.2.1 技术选型原则

| 原则 | 说明 |
|------|------|
| **中文优先** | 面向中文环境，文档和组件支持完善 |
| **组件丰富** | 后台管理 + C端体验兼顾 |
| **免费开源** | MIT许可证，可商用 |
| **成熟稳定** | 社区活跃，生态完善 |
| **版本兼容** | React 19 推荐，React 18 最低支持 |

#### 12.2.2 技术栈定义

```yaml
FrontendTechStack:
  # 核心框架
  framework:
    recommended: React 19         # 推荐版本，最佳体验
    minimum: React 18             # 最低支持版本
  language: TypeScript
  
  # UI组件库
  ui_library:
    primary: Ant Design 6.x       # 最新版，组件丰富，中文支持好
    icons: @ant-design/icons      # 官方图标库
    reference: https://github.com/ant-design/ant-design/issues/55805
    
  # 状态管理
  state_management:
    - Zustand                    # 轻量级状态
    - React Query                # 服务端状态
    
  # 通信
  communication:
    - WebSocket                  # 实时通信
    - REST API                   # 常规请求
    - SSE                        # 服务端推送
    
  # 工具链
  toolchain:
    - Vite                       # 构建工具
    - ESLint                     # 代码检查
    - Prettier                   # 代码格式化
```

#### 12.2.3 版本兼容说明

**Ant Design 6.x 要求**：
- React 最低版本：18（v6 移除了 React 18 之前的兼容逻辑）
- React 推荐版本：19（获得最佳体验和性能）
- 不再支持 IE 浏览器

**升级优势**：
- 纯 CSS Variables 样式架构，主题切换更轻量
- 全量组件语义化结构，支持更细粒度样式定制
- 启用 React Compiler 优化性能
- 新增瀑布流（Masonry）组件
- Tooltip 支持平移滑动
- Drawer 支持拖拽

**参考链接**：
- [Ant Design 6.0 发布公告](https://github.com/ant-design/ant-design/issues/55805)
- [Ant Design 官方文档](https://ant.design)

#### 12.2.4 技术栈分层

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          前端技术栈分层                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    Application Layer (应用层)                        │   │
│  │  - 页面组件                                                          │   │
│  │  - 业务逻辑                                                          │   │
│  │  - 路由管理                                                          │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ↓                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    Component Layer (组件层)                          │   │
│  │  - ChatBox 组件                                                      │   │
│  │  - InputBox 组件                                                     │   │
│  │  - Progress 组件                                                     │   │
│  │  - Message 组件                                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ↓                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    Adapter Layer (适配层)                            │   │
│  │  - UI类型适配器                                                      │   │
│  │  - 数据格式转换                                                      │   │
│  │  - 事件处理                                                          │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ↓                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    Communication Layer (通信层)                      │   │
│  │  - WebSocket Client                                                  │   │
│  │  - HTTP Client                                                       │   │
│  │  - SSE Client                                                        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 12.3 UI类型定义

#### 12.3.1 四种UI类型

```yaml
UITypes:
  
  chatbox:
    description: "对话框类型，支持多轮对话"
    features:
      - 消息历史显示
      - 流式输出
      - 富文本渲染
      - 文件上传
      - 快捷操作
    use_cases:
      - 智能助手
      - 客服机器人
      - 代码助手
      
  input_only:
    description: "纯输入框类型，单次交互"
    features:
      - 单次输入
      - 结果展示
      - 简洁界面
    use_cases:
      - 翻译工具
      - 文本生成
      - 数据处理
      
  api:
    description: "API类型，无用户界面"
    features:
      - RESTful接口
      - 批量处理
      - 异步任务
    use_cases:
      - 系统集成
      - 自动化流程
      - 后台任务
      
  autonomous:
    description: "自主服务类型，后台运行"
    features:
      - 定时触发
      - 事件驱动
      - 自主决策
    use_cases:
      - 监控告警
      - 数据同步
      - 自动报告
```

#### 12.3.2 UI类型适配器

```typescript
interface UIAdapter {
  type: 'chatbox' | 'input_only' | 'api' | 'autonomous';
  
  // 初始化
  initialize(config: UIConfig): void;
  
  // 渲染
  render(data: RenderData): void;
  
  // 事件处理
  onUserInput(callback: (input: UserInput) => void): void;
  onUserAction(callback: (action: UserAction) => void): void;
  
  // 状态更新
  updateState(state: AgentState): void;
  
  // 销毁
  destroy(): void;
}
```

### 12.4 通用组件定义

#### 12.4.1 核心组件列表

```yaml
CoreComponents:
  
  # 消息组件
  Message:
    description: "消息展示组件"
    variants:
      - user_message          # 用户消息
      - agent_message         # Agent消息
      - system_message        # 系统消息
      - error_message         # 错误消息
    features:
      - markdown渲染
      - 代码高亮
      - 复制功能
      - 点赞/踩
      
  # 输入组件
  InputBox:
    description: "用户输入组件"
    variants:
      - text_input            # 文本输入
      - textarea              # 多行文本
      - voice_input           # 语音输入
    features:
      - 自动补全
      - 历史记录
      - 快捷键
      - 字数统计
      
  # 进度组件
  Progress:
    description: "执行进度组件"
    variants:
      - linear                # 线性进度条
      - circular              # 圆形进度
      - step                  # 步骤进度
    features:
      - 实时更新
      - 取消操作
      - 详情展开
      
  # 工具调用组件
  ToolCall:
    description: "工具调用展示组件"
    variants:
      - inline                # 内联展示
      - card                  # 卡片展示
      - modal                 # 弹窗展示
    features:
      - 参数展示
      - 结果预览
      - 执行状态
      
  # 思考过程组件
  Thinking:
    description: "思考过程展示组件"
    variants:
      - collapsed             # 折叠展示
      - expanded              # 展开展示
    features:
      - 步骤展示
      - 耗时统计
      - 可折叠
```

#### 12.4.2 组件接口定义

```typescript
interface BaseComponent {
  id: string;
  type: string;
  className?: string;
  style?: React.CSSProperties;
}

interface MessageProps extends BaseComponent {
  role: 'user' | 'agent' | 'system' | 'error';
  content: string;
  timestamp: Date;
  metadata?: {
    model?: string;
    tokens?: number;
    latency?: number;
  };
}

interface InputBoxProps extends BaseComponent {
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
  onSubmit: (value: string) => void;
  onCancel?: () => void;
}

interface ProgressProps extends BaseComponent {
  value: number;
  max: number;
  label?: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  steps?: StepInfo[];
}

interface ToolCallProps extends BaseComponent {
  toolId: string;
  toolName: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  status: 'pending' | 'running' | 'success' | 'error';
  duration?: number;
}
```

### 12.5 UI/UX 统一标准

#### 12.5.1 设计原则

```yaml
DesignPrinciples:
  
  consistency:
    description: "一致性"
    rules:
      - 相同功能使用相同的交互方式
      - 统一的视觉语言
      - 一致的反馈机制
      
  clarity:
    description: "清晰性"
    rules:
      - 明确的操作提示
      - 清晰的状态反馈
      - 简洁的信息展示
      
  efficiency:
    description: "高效性"
    rules:
      - 最小化操作步骤
      - 快捷键支持
      - 智能默认值
      
  accessibility:
    description: "可访问性"
    rules:
      - 键盘导航支持
      - 屏幕阅读器兼容
      - 颜色对比度达标
```

#### 12.5.2 视觉规范（基于Ant Design）

```yaml
VisualSpecs:
  
  colors:
    primary: "#1677FF"           # Ant Design 主色
    success: "#52C41A"           # 成功色
    warning: "#FAAD14"           # 警告色
    error: "#FF4D4F"             # 错误色
    info: "#1677FF"              # 信息色
      
  typography:
    fontFamily: 
      - "-apple-system"
      - "BlinkMacSystemFont"
      - "'Segoe UI'"
      - "Roboto"
      - "'Helvetica Neue'"
      - "Arial"
      - "'Noto Sans'"
      - "sans-serif"
    fontSize:
      xs: 12
      sm: 14
      base: 14
      lg: 16
      xl: 20
      
  spacing:
    xs: 4
    sm: 8
    md: 16
    lg: 24
    xl: 32
    
  borderRadius:
    sm: 4
    md: 6
    lg: 8
```

#### 12.5.3 交互规范

```yaml
InteractionSpecs:
  
  # 反馈时机
  feedback:
    immediate:                   # 即时反馈
      - 按钮点击
      - 输入聚焦
      - 鼠标悬停
    delayed:                     # 延迟反馈
      - 提交表单: 100ms
      - 加载数据: 300ms
      - 长时间操作: 显示进度
      
  # 动画时长
  animation:
    fast: 150                    # 快速动画(ms)
    normal: 300                  # 常规动画(ms)
    slow: 500                    # 慢速动画(ms)
    
  # 加载状态
  loading:
    skeleton: true               # 骨架屏
    spinner: true                # 加载动画
    progress: true               # 进度条
    
  # 错误处理
  error:
    inline: true                 # 内联错误提示
    toast: true                  # Toast通知
    modal: true                  # 弹窗错误
```

#### 12.5.4 响应式规范

```yaml
ResponsiveSpecs:
  
  breakpoints:
    mobile: 576                  # 手机
    tablet: 768                  # 平板
    desktop: 992                 # 桌面
    wide: 1200                   # 宽屏
    
  layout:
    mobile:
      - 单列布局
      - 底部导航
      - 全屏对话
    tablet:
      - 双列布局
      - 侧边导航
      - 分屏显示
    desktop:
      - 多列布局
      - 固定侧边栏
      - 浮动窗口
```

### 12.6 通信接口定义

#### 12.6.1 前后端通信协议

```yaml
CommunicationProtocol:
  
  # WebSocket 消息格式
  websocket:
    # 客户端 → 服务端
    client_messages:
      - type: "user_input"
        payload:
          session_id: string
          content: string
          metadata: object
          
      - type: "cancel"
        payload:
          execution_id: string
          
    # 服务端 → 客户端
    server_messages:
      - type: "message"
        payload:
          id: string
          role: "agent"
          content: string
          timestamp: number
          
      - type: "streaming"
        payload:
          id: string
          chunk: string
          is_final: boolean
          
      - type: "tool_call"
        payload:
          id: string
          tool_name: string
          status: string
          input: object
          output: object
          
      - type: "progress"
        payload:
          execution_id: string
          step: string
          progress: number
          message: string
          
      - type: "error"
        payload:
          code: string
          message: string
          details: object
          
  # REST API
  rest:
    endpoints:
      - POST /api/chat
      - POST /api/execute
      - GET /api/history/{session_id}
      - GET /api/status/{execution_id}
```

#### 12.6.2 数据传输格式

```typescript
interface ChatRequest {
  session_id: string;
  agent_id: string;
  message: string;
  context?: {
    history?: Message[];
    variables?: Record<string, unknown>;
  };
  options?: {
    stream?: boolean;
    timeout?: number;
  };
}

interface ChatResponse {
  id: string;
  session_id: string;
  message: Message;
  metadata: {
    model: string;
    tokens_used: number;
    latency_ms: number;
  };
}

interface StreamingChunk {
  id: string;
  delta: string;
  is_final: boolean;
}
```

### 12.7 主题与国际化

#### 12.7.1 主题系统

```yaml
ThemeSystem:
  # 主题模式
  modes:
    - light                      # 亮色主题
    - dark                       # 暗色主题
    - compact                    # 紧凑主题
    
  # Ant Design 主题定制
  theme_config:
    token:
      colorPrimary: "#1677FF"
      borderRadius: 6
      fontSize: 14
```

#### 12.7.2 国际化

```yaml
Internationalization:
  # 支持语言
  languages:
    - zh-CN                      # 简体中文（默认）
    - en-US                      # 英语
    
  # Ant Design 国际化配置
  antd_locale:
    zh-CN: zhCN
    en-US: enUS
```

### 12.8 组件库结构

```
src/
├── components/                     # 组件目录
│   ├── ui/                         # 基础UI组件（基于Ant Design封装）
│   │   ├── Button/
│   │   ├── Input/
│   │   ├── Card/
│   │   └── ...
│   │
│   ├── chat/                       # 聊天相关组件
│   │   ├── ChatBox/
│   │   ├── Message/
│   │   ├── MessageList/
│   │   └── InputBox/
│   │
│   ├── execution/                  # 执行相关组件
│   │   ├── Progress/
│   │   ├── ToolCall/
│   │   ├── Thinking/
│   │   └── ErrorBoundary/
│   │
│   └── layout/                     # 布局组件
│       ├── Header/
│       ├── Sidebar/
│       └── Container/
│
├── adapters/                       # UI适配器
│   ├── ChatboxAdapter.ts
│   ├── InputOnlyAdapter.ts
│   ├── ApiAdapter.ts
│   └── AutonomousAdapter.ts
│
├── hooks/                          # 自定义Hooks
│   ├── useChat.ts
│   ├── useStreaming.ts
│   └── useAgent.ts
│
├── stores/                         # 状态管理
│   ├── chatStore.ts
│   ├── sessionStore.ts
│   └── settingsStore.ts
│
├── services/                       # 服务层
│   ├── api.ts
│   ├── websocket.ts
│   └── storage.ts
│
├── types/                          # 类型定义
│   ├── message.ts
│   ├── agent.ts
│   └── ui.ts
│
└── styles/                         # 样式文件
    ├── globals.css
    └── themes/
```

### 12.9 决策总结

| 讨论点 | 决策 | 理由 |
|--------|------|------|
| **技术栈** | React 19（推荐）/ React 18（最低）+ TypeScript + Ant Design 6.x | 中文支持好、组件丰富、免费开源、版本兼容性好 |
| **UI类型** | 四种：Chatbox/Input/API/Autonomous | 覆盖主要使用场景 |
| **组件化** | 核心组件 + 业务组件分层 | 可复用，易维护 |
| **设计规范** | 基于Ant Design的视觉/交互/响应式规范 | 保证一致性体验 |
| **通信协议** | WebSocket + REST API | 实时性与兼容性兼顾 |
| **主题系统** | 亮/暗/紧凑主题 + 国际化 | 适配不同用户需求 |

---

## 十三、企业接入层

> 详细设计请参考：[企业接入层设计文档](./enterprise_integration.md)

### 13.1 核心理念

**即插即用**：企业可以快速接入自己的专属数据，将 SOP 转化成 Skills，无需深度开发即可使用。

### 13.2 三大接入模块

| 模块 | 说明 |
|------|------|
| **数据源接入 (Connector)** | 连接 SQL 数据库、文档库、API 等企业数据源，自动生成数据访问 Tool |
| **SOP 转换器 (Converter)** | 将企业标准作业流程转化为可执行的 Skill（支持模板创建、文档导入、AI辅助） |
| **配置管理 (Manager)** | 统一管理数据源、Skills、Agents 等配置 |

### 13.3 系统层次

```
Layer 4: 用户界面层
Layer 3: Agent层
Layer 2: 能力层 (Skills / Tools / 编排引擎)
Layer 1: 企业接入层 ← 【即插即用接入点】
Layer 0: 企业数据层 (SQL数据库 / 文档库 / API服务 / 知识库)
```

---

## 十四、技术选型

> 详细内容请参考：[技术选型文档](./tech_stack.md)

### 14.1 技术栈总览

| 层级 | 技术 | 版本 |
|------|------|------|
| **前端** | React + Ant Design | 19 + 6.x |
| **后端** | Node.js + Fastify | 20+ + 5.x |
| **数据库** | PostgreSQL + Prisma | 15+ + 6.x |
| **向量检索** | pgvector（渐进式） | - |
| **缓存** | Redis | 7+ |
| **LLM** | 自封装SDK（多模型支持） | - |
| **部署** | Docker + Docker Compose | - |

### 14.2 架构模式

**前后端分离架构**：
- 前端：React 19 + Ant Design 6.x（独立部署）
- 后端：Fastify（独立部署）
- 通信：REST API + WebSocket

---

## 十五、待讨论事项

- [ ] Agent 间通信协议：消息格式、事件机制（**延后**：先聚焦单Agent完善，后续根据实际需求确定）
- [x] ~~后端技术选型：编程语言、Web框架、数据库、LLM SDK~~
- [x] ~~Skill 编排引擎：Workflow的执行调度~~
- [x] ~~Tool 注册与发现：动态加载机制~~
- [x] ~~配置存储方案：JSON/YAML/数据库~~
- [x] ~~前端适配层：不同UI类型的统一接口~~
- [x] ~~企业接入层：数据源接入、SOP转换、配置管理~~

---

## 十六、开发策略

### 16.1 渐进式开发路线

采用**先单Agent、后多Agent协作**的渐进式策略：

```
Phase 1: 单Agent完善
├── Agent 核心能力实现
├── Skill 编排引擎
├── Tool 注册与发现
├── 配置存储方案
├── 前端适配层
├── 企业接入层
└── 技术选型落地

Phase 2: 多Agent协作（后续扩展）
├── Agent 间通信协议
├── 协作模式实现
└── 集群管理
```

### 16.2 决策依据

| 功能 | 当前状态 | 理由 |
|------|----------|------|
| **单Agent能力** | 优先实现 | 是所有功能的基础 |
| **Agent间通信** | 延后处理 | 先把单Agent打磨完善，再根据实际需求确定通信方式 |

---

## 十七、更新日志

| 日期 | 内容 |
|------|------|
| 2026-02-12 | 初始版本：核心概念、Agent类型、Skill/Tool定义、Agent组成架构、协作模式 |
| 2026-02-12 | 新增：Skill编排引擎完整设计（执行引擎、状态存储、并行控制、错误处理等） |
| 2026-02-12 | 新增：Tool注册与发现机制（精简版，工具从属于Agent配置） |
| 2026-02-12 | 新增：开发策略（渐进式路线，先单Agent后多Agent协作） |
| 2026-02-12 | 新增：配置存储方案（三维分类：时效性、生命周期、使用场景） |
| 2026-02-12 | 新增：前端适配层（React + Ant Design 6.x、UI类型、组件定义、设计规范） |
| 2026-02-12 | 更新：前端技术栈版本兼容说明（React 19推荐/React 18最低支持，添加Ant Design 6.0发布公告链接） |
| 2026-02-12 | 新增：企业接入层设计文档（数据源接入、SOP转换器、配置管理） |
| 2026-02-12 | 新增：技术选型文档（Node.js + Fastify + PostgreSQL + Prisma，多模型LLM支持） |
| 2026-02-13 | 新增：向量数据库选型（pgvector渐进式方案，中小企业适用） |
