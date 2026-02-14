# 企业接入层设计文档

> 本文档记录 Agent 集群的企业即插即用接入方案，包括数据源接入、SOP转换、配置管理等内容。

---

## 一、设计目标

### 1.1 核心理念

**即插即用**：企业可以快速接入自己的专属数据，将 SOP 转化成 Skills，无需深度开发即可使用。

### 1.2 接入能力

| 接入类型 | 说明 |
|----------|------|
| **数据接入** | 连接 SQL 数据库、文档库、API 等企业数据源 |
| **SOP 转换** | 将企业标准作业流程转化为可执行的 Skill |
| **配置管理** | 统一管理数据源、Skills、Agents 等配置 |

---

## 二、接入层架构

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        企业接入层架构                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                    企业接入层 (Enterprise Integration Layer)         │  │
│   │                                                                     │  │
│   │   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐            │  │
│   │   │  数据源接入  │   │  SOP转换器  │   │  配置管理   │            │  │
│   │   │  Connector  │   │  Converter  │   │   Manager   │            │  │
│   │   └─────────────┘   └─────────────┘   └─────────────┘            │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↓                                        │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                    Agent 集群核心                                    │  │
│   │   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐            │  │
│   │   │   Skills    │   │   Tools     │   │   Agents    │            │  │
│   │   │  (SOP定义)  │   │ (数据访问)  │   │  (执行器)   │            │  │
│   │   └─────────────┘   └─────────────┘   └─────────────┘            │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 系统层次

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          系统架构层次                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   Layer 4: 用户界面层                                                        │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   Chatbox / Input Box / API / Autonomous                            │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↑                                        │
│   Layer 3: Agent层                                                          │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   Skill Agent / Tool Agent / Chat Agent                             │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↑                                        │
│   Layer 2: 能力层                                                           │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   Skills (SOP)  │  Tools (数据访问)  │  编排引擎                     │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↑                                        │
│   Layer 1: 企业接入层 ← 【即插即用接入点】                                    │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   数据源Connector  │  SOP Converter  │  配置Manager                  │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↑                                        │
│   Layer 0: 企业数据层                                                        │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   SQL数据库  │  文档库  │  API服务  │  知识库                        │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 三、数据源接入 (Connector)

### 3.1 支持的数据源类型

```yaml
DataSourceTypes:
  
  sql:
    description: "关系型数据库"
    supported:
      - MySQL
      - PostgreSQL
      - Oracle
      - SQL Server
      - SQLite
    features:
      - 自动发现表结构
      - 生成查询Tool
      - 数据脱敏
      - 访问权限控制
      
  document:
    description: "文档存储"
    supported:
      - 本地文件系统
      - MinIO
      - AWS S3
      - 阿里云OSS
    formats:
      - PDF
      - Word (doc/docx)
      - Excel (xls/xlsx)
      - Markdown
      - TXT
    features:
      - 文档解析
      - 内容提取
      - 向量化存储
      
  api:
    description: "API服务"
    supported:
      - REST API
      - GraphQL
      - gRPC
    features:
      - OpenAPI/Swagger导入
      - 自动生成调用Tool
      - 认证配置
      
  knowledge_base:
    description: "知识库系统"
    supported:
      - 向量数据库 (Milvus/Pinecone/Weaviate)
      - Elasticsearch
      - 企业知识库
    features:
      - 语义检索
      - RAG支持
```

### 3.2 接入流程

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        数据源接入流程                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   Step 1: 配置连接                                                          │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   输入：数据源类型、连接地址、认证信息                                 │  │
│   │   输出：connection_config                                            │  │
│   │   操作：测试连接、保存配置                                            │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↓                                        │
│   Step 2: 自动发现                                                          │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   输入：connection_config                                            │  │
│   │   输出：schema_info（表结构/文档结构/API定义）                         │  │
│   │   操作：扫描数据结构、生成元数据                                      │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↓                                        │
│   Step 3: 生成Tool                                                          │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   输入：schema_info + 选择的数据对象                                   │  │
│   │   输出：data_access_tools                                            │  │
│   │   操作：自动生成查询/读取Tool定义                                      │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↓                                        │
│   Step 4: 权限配置                                                          │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   输入：data_access_tools                                            │  │
│   │   输出：access_policies                                              │  │
│   │   操作：配置访问权限、脱敏规则、审计策略                               │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↓                                        │
│   Step 5: 绑定Agent                                                         │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │   输入：data_access_tools + agent_id                                 │  │
│   │   输出：agent_tool_binding                                           │  │
│   │   操作：将Tool添加到Agent的allowed_tools中                            │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 3.3 数据源配置示例

```yaml
DataSourceConfig:
  id: company_mysql
  name: 公司业务数据库
  type: sql
  
  connection:
    host: mysql.company.com
    port: 3306
    database: business_db
    username: ${MYSQL_USERNAME}      # 环境变量引用
    password: ${MYSQL_PASSWORD}
    
  discovery:
    auto_scan: true
    include_tables: [users, orders, products]
    exclude_tables: [audit_logs, temp_*]
    
  tools:
    - id: query_orders
      name: 查询订单
      type: sql_query
      table: orders
      description: "查询订单数据"
      
    - id: query_users
      name: 查询用户
      type: sql_query
      table: users
      description: "查询用户数据"
      
  security:
    mask_fields: [password, phone, id_card]
    row_level_filter: "company_id = ${CURRENT_COMPANY_ID}"
    audit_enabled: true
```

### 3.4 自动生成的Tool定义

```yaml
AutoGeneratedTool:
  id: query_orders
  name: 查询订单
  version: 1.0.0
  description: 从业务数据库查询订单数据
  category: data
  tags: [sql, database, orders]
  
  input_schema:
    type: object
    properties:
      order_id:
        type: string
        description: 订单ID
      status:
        type: string
        enum: [pending, paid, shipped, completed]
      date_from:
        type: string
        format: date
      date_to:
        type: string
        format: date
      limit:
        type: integer
        default: 100
        maximum: 1000
        
  output_schema:
    type: object
    properties:
      orders:
        type: array
        items:
          type: object
          
  execution:
    type: builtin
    entrypoint: connectors.sql.query
    runtime: python
    timeout: 30
    
  permissions:
    network: true
    datasource: company_mysql
```

---

## 四、SOP转换器 (Converter)

### 4.1 转换方式

```yaml
SOPConversionMethods:
  
  template:
    description: "使用模板快速创建"
    input: 表单填写
    output: Skill YAML
    suitable_for: 
      - 标准化流程
      - 简单任务
    advantage: 快速、准确
    example:
      - 选择模板类型（如：数据查询报告）
      - 填写关键参数
      - 生成Skill
      
  import:
    description: "导入已有SOP文档"
    input: PDF/Word/Markdown文件
    output: Skill YAML（需人工确认）
    suitable_for:
      - 已有文档化SOP
      - 复杂流程
    advantage: 保留原有内容
    flow:
      - 上传文档
      - 解析文档结构
      - 识别步骤和条件
      - 生成Skill草稿
      - 人工确认和调整
      
  ai_assist:
    description: "AI辅助生成"
    input: 自然语言描述
    output: Skill YAML（需人工确认）
    suitable_for:
      - 新建SOP
      - 快速原型
    advantage: 灵活、智能
    flow:
      - 描述需求
      - AI生成Skill草稿
      - 人工确认和调整
```

### 4.2 SOP元素映射

| SOP元素 | Skill元素 | 说明 |
|---------|-----------|------|
| 步骤 | Workflow Step | 执行单元 |
| 判断条件 | Condition Step | 条件分支 |
| 循环操作 | Loop Step | 循环执行 |
| 数据查询 | Tool Call | 调用数据访问Tool |
| 数据处理 | Transform Step | 数据转换 |
| 输出模板 | LLM Call / Transform | 结果生成 |
| 人工确认 | Dialog Step | 用户交互 |

### 4.3 转换流程

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        SOP转换流程                                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                         输入方式选择                                  │  │
│   │                                                                     │  │
│   │   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐            │  │
│   │   │   模板创建   │   │   文档导入   │   │   AI辅助    │            │  │
│   │   └──────┬──────┘   └──────┬──────┘   └──────┬──────┘            │  │
│   │          │                 │                 │                    │  │
│   └──────────┼─────────────────┼─────────────────┼────────────────────┘  │
│              │                 │                 │                        │
│              ↓                 ↓                 ↓                        │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                         解析与转换                                   │  │
│   │                                                                     │  │
│   │   - 识别步骤结构                                                     │  │
│   │   - 映射Skill元素                                                    │  │
│   │   - 关联数据Tool                                                     │  │
│   │   - 生成Workflow定义                                                 │  │
│   │                                                                     │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↓                                        │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                         人工确认                                     │  │
│   │                                                                     │  │
│   │   - 预览生成的Skill                                                  │  │
│   │   - 调整步骤和参数                                                   │  │
│   │   - 测试执行                                                         │  │
│   │   - 确认保存                                                         │  │
│   │                                                                     │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                    ↓                                        │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                         发布使用                                     │  │
│   │                                                                     │  │
│   │   - 注册到Skill仓库                                                  │  │
│   │   - 绑定到Agent                                                      │  │
│   │   - 配置权限                                                         │  │
│   │                                                                     │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 4.4 SOP转换示例

**原始SOP文档**：
```
客户投诉处理流程

1. 接收投诉
   - 记录客户信息
   - 记录投诉内容
   
2. 查询订单
   - 根据客户信息查询相关订单
   - 确认订单状态
   
3. 判断投诉类型
   - 如果是物流问题 → 转物流部门
   - 如果是产品质量问题 → 转质检部门
   - 如果是服务问题 → 转客服主管
   
4. 生成处理方案
   - 根据投诉类型生成解决方案
   - 方案需包含补偿措施
   
5. 回复客户
   - 发送处理结果给客户
   - 记录处理结果
```

**转换后的Skill定义**：
```yaml
skill:
  id: customer_complaint_handling
  name: 客户投诉处理
  version: 1.0.0
  description: 处理客户投诉的标准流程
  
  workflows:
    - id: main_flow
      name: 主流程
      steps:
        - id: receive_complaint
          type: dialog
          message: "请提供客户信息和投诉内容"
          output_variable: complaint_info
          
        - id: query_order
          type: tool_call
          tool: query_orders
          parameters:
            customer_id: "${complaint_info.customer_id}"
          output_variable: order_info
          
        - id: classify_complaint
          type: llm_call
          prompt: |
            根据投诉内容判断类型：
            投诉内容：${complaint_info.content}
            订单信息：${order_info}
            返回类型：logistics/quality/service
          output_variable: complaint_type
          
        - id: route_department
          type: condition
          expression: "${complaint_type}"
          branches:
            logistics: [handle_logistics]
            quality: [handle_quality]
            service: [handle_service]
            
        - id: handle_logistics
          type: llm_call
          prompt: "生成物流问题的解决方案..."
          output_variable: solution
          
        - id: handle_quality
          type: llm_call
          prompt: "生成质量问题的解决方案..."
          output_variable: solution
          
        - id: handle_service
          type: llm_call
          prompt: "生成服务问题的解决方案..."
          output_variable: solution
          
        - id: reply_customer
          type: tool_call
          tool: send_notification
          parameters:
            customer_id: "${complaint_info.customer_id}"
            message: "${solution}"
```

---

## 五、配置管理 (Manager)

### 5.1 配置内容

```yaml
ConfigCategories:
  
  datasource:
    name: 数据源配置
    items:
      - 连接配置
      - 凭证管理
      - 访问策略
      - 脱敏规则
      
  skill:
    name: Skill配置
    items:
      - Skill定义
      - 版本管理
      - 权限分配
      - 执行策略
      
  agent:
    name: Agent配置
    items:
      - Agent定义
      - 能力绑定
      - 模型选择
      - 参数配置
      
  security:
    name: 安全配置
    items:
      - API密钥管理
      - 访问控制
      - 审计日志
      - 敏感数据处理
```

### 5.2 配置管理界面

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          配置管理界面                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │  侧边导航                          主内容区                           │  │
│   │                                                                     │  │
│   │  ┌───────────┐   ┌─────────────────────────────────────────────┐  │  │
│   │  │ 数据源管理 │   │  数据源列表                                   │  │  │
│   │  │  - MySQL  │   │  ┌───────────────────────────────────────┐  │  │  │
│   │  │  - 文档库 │   │  │ 公司业务数据库 [MySQL]     [编辑][删除] │  │  │  │
│   │  │  - API    │   │  │ 文档知识库 [MinIO]         [编辑][删除] │  │  │  │
│   │  ├───────────┤   │  │ 外部API [REST]             [编辑][删除] │  │  │  │
│   │  │ Skill管理 │   │  └───────────────────────────────────────┘  │  │  │
│   │  │  - 已创建 │   │                                             │  │  │
│   │  │  - 模板库 │   │  [+ 新增数据源]                              │  │  │
│   │  ├───────────┤   │                                             │  │  │
│   │  │ Agent管理 │   └─────────────────────────────────────────────┘  │  │
│   │  │  - 配置   │                                                     │  │
│   │  │  - 绑定   │                                                     │  │
│   │  ├───────────┤                                                     │  │
│   │  │ 安全设置  │                                                     │  │
│   │  │  - 密钥   │                                                     │  │
│   │  │  - 审计   │                                                     │  │
│   │  └───────────┘                                                     │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 5.3 配置存储

```yaml
ConfigStorage:
  # 配置文件存储
  files:
    location: config/
    structure:
      - datasources/           # 数据源配置
      - skills/                # Skill定义
      - agents/                # Agent配置
      - security/              # 安全配置
      
  # 敏感信息存储
  secrets:
    backend: vault             # 或环境变量
    items:
      - database_passwords
      - api_keys
      - encryption_keys
      
  # 版本控制
  version_control:
    enabled: true
    backend: git
    auto_commit: true
```

---

## 六、安全与权限

### 6.1 数据安全

```yaml
DataSecurity:
  
  # 数据脱敏
  masking:
    rules:
      - field: phone
        method: partial         # 138****1234
        
      - field: id_card
        method: partial         # 110***********1234
        
      - field: password
        method: full            # ******
        
  # 访问控制
  access_control:
    model: RBAC
    roles:
      - admin: 完全访问
      - operator: 读写访问
      - viewer: 只读访问
      
  # 审计日志
  audit:
    enabled: true
    events:
      - data_access
      - config_change
      - skill_execution
```

### 6.2 凭证管理

```yaml
CredentialManagement:
  
  # 存储方式
  storage:
    type: encrypted             # 加密存储
    backend: vault / env_vars
    
  # 凭证类型
  types:
    - database_credentials
    - api_keys
    - oauth_tokens
    
  # 轮换策略
  rotation:
    enabled: true
    interval: 90d
    notify_before: 7d
```

---

## 七、快速接入指南

### 7.1 接入步骤

```
Step 1: 环境准备
├── 部署 Agent 集群
├── 配置数据库连接
└── 配置 LLM API

Step 2: 数据接入
├── 添加数据源
├── 扫描数据结构
├── 生成数据访问 Tool
└── 配置访问权限

Step 3: SOP 转换
├── 选择转换方式
├── 生成 Skill 定义
├── 测试验证
└── 发布使用

Step 4: Agent 配置
├── 创建 Agent
├── 绑定 Skills 和 Tools
├── 配置模型参数
└── 测试运行

Step 5: 上线使用
├── 配置前端界面
├── 用户权限分配
└── 监控运维
```

### 7.2 接入检查清单

| 检查项 | 状态 | 说明 |
|--------|------|------|
| 数据源连接测试 | ☐ | 确保能正常连接企业数据源 |
| 数据访问权限 | ☐ | 确认访问权限和脱敏规则 |
| Skill 测试通过 | ☐ | 验证 SOP 转换结果正确 |
| Agent 功能验证 | ☐ | 确认 Agent 能正常执行任务 |
| 安全配置完成 | ☐ | 凭证管理、访问控制配置完成 |
| 监控告警配置 | ☐ | 日志、监控、告警配置完成 |

---

## 八、待讨论事项

- [ ] 后端技术选型（影响接入层实现）
- [ ] 数据源Connector的具体实现方案
- [ ] SOP转换器的AI辅助能力设计
- [ ] 配置管理的UI/UX设计

---

## 九、更新日志

| 日期 | 内容 |
|------|------|
| 2026-02-13 | 初始版本：企业接入层架构设计 |
