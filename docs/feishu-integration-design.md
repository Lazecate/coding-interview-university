# 飞书机器人 SDK 集成设计方案

## 一、概述

本文档描述 Utenon 系统与飞书自建应用机器人的集成方案。通过集成，飞书用户可以与 Utenon Agent 进行对话，Agent 根据其配置和能力（Tools、Skills）做出响应，响应内容支持以文本消息或飞书文档的形式返回。

### 1.1 架构定位

飞书对接能力属于 **服务端集成层 (Server-side Integration Layer)**，兼具双重角色：

| 方向 | 角色 | 说明 |
|------|------|------|
| 入站 | Webhook Server | 接收飞书平台推送的消息事件 |
| 出站 | API Client | 调用飞书开放平台 API 发送响应 |

### 1.2 技术选型

使用飞书官方提供的服务端 SDK：

| 项目 | 信息 |
|------|------|
| npm 包名 | `@larksuiteoapi/node-sdk` |
| 官方文档 | https://open.feishu.cn/document/ukTMukTMukTM/server-side-sdk/nodejs-sdk/preparation-before-development |
| 支持语言 | Node.js / Go / Python / Java |

---

## 二、业务流程

```
┌──────────────┐      消息事件       ┌──────────────────┐
│   飞书用户    │ ─────────────────▶ │    Utenon        │
│  (客户端)    │    POST /webhook    │  (服务端)        │
└──────────────┘                     │                  │
                                     │  1. 验证签名     │
                                     │  2. 解析消息     │
                                     │  3. 查找 Agent   │
                                     │     ↓            │
                                     │  4. Agent 处理   │
                                     │     ↓            │
                                     │  5. 生成响应     │
                                     │     ↓            │
┌──────────────┐      API 调用       │                  │
│   飞书用户    │ ◀──────────────── │                  │
│  (接收端)    │   文本消息/文档     └──────────────────┘
└──────────────┘
```

### 2.1 消息接收流程

1. 飞书用户向自建应用机器人发送消息
2. 飞书平台推送消息事件到 Utenon Webhook 端点
3. Utenon 验证请求签名
4. 解析消息内容，提取用户输入
5. 根据 `appId` 查找绑定的 Agent
6. Agent 处理用户输入（调用 LLM + Tools + Skills）
7. Agent 生成响应

### 2.2 消息发送流程

1. Agent 响应通过消息桥梁转发
2. 判断响应类型：文本消息 或 飞书文档
3. 调用飞书 API 发送响应
4. 响应送达飞书用户

---

## 三、数据库模型设计

### 3.1 Agent 表扩展

在现有 `Agent` 模型中添加飞书 Bot 配置字段：

```prisma
model Agent {
  id          String   @id @default(cuid())
  name        String
  type        String   // chat, tool, skill
  description String?
  config      Json     // Agent 配置（模型、能力等）
  status      String   @default("active")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  // 飞书 Bot 配置（可选）
  feishuAppId         String?   // 飞书应用 App ID
  feishuAppSecret    String?   // 飞书应用 App Secret（加密存储）
  feishuBotEnabled   Boolean   @default(false)
  feishuVerificationToken String?  // 飞书 verification token
  feishuEncryptKey   String?   // 飞书加密密钥（可选）

  conversations Conversation[]
  sessions      Session[]
  executions    Execution[]

  @@map("agents")
}
```

### 3.2 设计说明

- **一对一阵营**：一个 Agent 最多绑定一个飞书应用
- **凭证管理**：`feishuAppSecret` 应加密存储
- **会话复用**：飞书用户消息路由到现有 `Session`，无需新建表

---

## 四、文件结构设计

```
backend/src/
├── connectors/
│   └── feishu/
│       ├── index.ts                # 导出入口
│       ├── types.ts                # 类型定义
│       ├── client.ts               # 飞书 SDK 客户端封装
│       ├── signature.ts            # 签名校验
│       ├── event-handler.ts        # 事件处理
│       ├── bot.ts                  # Bot 控制器
│       ├── session-manager.ts      # 会话管理
│       └── bridge.ts               # Agent ↔ 飞书消息桥梁
│
├── api/routes/
│   └── feishu.ts                   # Webhook 路由
│
├── executors/builtin/feishu/
│   ├── send-message.ts            # 发送文本消息
│   ├── send-card.ts               # 发送卡片消息
│   ├── create-document.ts         # 创建飞书文档
│   └── index.ts
│
└── services/
    └── feishu.service.ts          # 飞书服务层
```

---

## 五、API 路由设计

### 5.1 Webhook 端点

```
POST /api/feishu/webhook/:appId
```

| 参数 | 类型 | 说明 |
|------|------|------|
| appId | Path | 飞书应用 App ID |

**请求头**：
- `X-Lark-Signature`: 飞书签名
- `X-Lark-Timestamp`: 时间戳
- `Content-Type`: application/json

**请求体**（飞书事件回调）：
```json
{
  "challenge": "xxx",           // URL 验证
  "type": "event_callback",
  "event": {
    "type": "im.message.receive_v1",
    "message": {
      "message_id": "xxx",
      "sender": { "open_id": "xxx" },
      "message_type": "text",
      "body": { "content": "用户消息内容" }
    }
  }
}
```

### 5.2 响应格式

- **URL 验证挑战**：
```json
{ "challenge": "xxx" }
```

- **消息处理响应**：
```json
{ "code": 0, "msg": "success" }
```

---

## 六、Tool 定义设计

Agent 可调用的飞书相关 Tools：

### 6.1 feishu-send-message

发送文本消息到飞书用户或群聊。

```typescript
{
  id: 'feishu-send-message',
  name: '飞书发送消息',
  description: '向飞书用户或群聊发送文本消息',
  category: 'integration',
  inputSchema: {
    type: 'object',
    properties: {
      receiver: { 
        type: 'string', 
        description: '接收者 OpenID 或群聊 ID' 
      },
      receiverType: {
        type: 'string',
        enum: ['user', 'chat'],
        description: '接收者类型'
      },
      content: { 
        type: 'string',
        description: '消息内容' 
      }
    },
    required: ['receiver', 'content']
  }
}
```

### 6.2 feishu-send-card

发送交互式卡片消息。

```typescript
{
  id: 'feishu-send-card',
  name: '飞书发送卡片消息',
  description: '发送交互式卡片消息（支持按钮、表单等）',
  inputSchema: {
    type: 'object',
    properties: {
      receiver: { type: 'string' },
      cardTemplate: { 
        type: 'string', 
        enum: ['simple', 'rich-text', 'form'] 
      },
      cardContent: { type: 'object' },
      actionCallbackUrl: { type: 'string' }
    }
  }
}
```

### 6.3 feishu-create-document

创建或写入飞书云文档。

```typescript
{
  id: 'feishu-create-document',
  name: '飞书创建文档',
  description: '在飞书中创建云文档',
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: '文档标题' },
      content: { type: 'string', description: '文档内容（Markdown）' },
      parentNodeToken: { 
        type: 'string', 
        description: '父文件夹 Node Token（可选）' 
      }
    },
    required: ['title', 'content']
  }
}
```

### 6.4 Tool 执行时的凭证获取

Tool 执行时，通过 Agent 上下文获取飞书凭证：

```typescript
// 在 Tool 执行器中
const agent = await prisma.agent.findUnique({ where: { id: agentId } });
const feishuClient = new FeishuClient({
  appId: agent.feishuAppId,
  appSecret: agent.feishuAppSecret,
});
```

---

## 七、消息类型映射

| 飞书消息类型 | Utenon 内部格式 | 说明 |
|-------------|----------------|------|
| `text` | `text` | 纯文本 |
| `post` | `rich-text` | 富文本 |
| `image` | `image` | 图片 |
| `file` | `file` | 文件 |
| `interactive` | `card` | 卡片消息 |

---

## 八、事件订阅

需要处理的飞书事件：

| 事件类型 | 说明 |
|---------|------|
| `im.message.receive_v1` | 接收消息事件 |
| `im.chat.member.bot_added_v1` | 机器人被添加到群聊 |
| `im.chat.member.bot_removed_v1` | 机器人被移出群聊 |
| `im.chat.interactive` | 卡片交互事件 |

---

## 九、安全机制

### 9.1 签名验证

使用 `HmacSHA256` 验证请求来源：

```typescript
import { createHash, createHmac } from 'crypto';

function verifySignature(
  signature: string,
  timestamp: string,
  body: string,
  encryptKey: string
): boolean {
  const signStr = timestamp + body;
  const expectedSignature = createHmac('sha256', encryptKey)
    .update(signStr)
    .digest('base64');
  return signature === expectedSignature;
}
```

### 9.2 Token 管理

- SDK 自动管理 `tenant_access_token` 的获取与刷新
- `app_access_token` 按需获取

### 9.3 加密存储

`feishuAppSecret` 和 `feishuEncryptKey` 在数据库中应加密存储

---

## 十、环境变量配置

```env
# 飞书配置（如需全局默认配置）
FEISHU_APP_ID=
FEISHU_APP_SECRET=
```

---

## 十一、实施步骤

| 阶段 | 任务 | 复杂度 |
|------|------|--------|
| Phase 1 | 安装飞书 SDK | ⭐ |
| Phase 2 | 扩展 Agent 数据模型 | ⭐ |
| Phase 3 | 创建飞书适配器核心（Client、签名校验） | ⭐⭐ |
| Phase 4 | 实现 Webhook 路由和事件处理 | ⭐⭐⭐ |
| Phase 5 | 实现会话管理与 Agent 集成 | ⭐⭐⭐ |
| Phase 6 | 创建 Agent 可调用 Tools | ⭐⭐ |
| Phase 7 | 卡片消息与交互回调 | ⭐⭐⭐ |
| Phase 8 | 测试与优化 | ⭐⭐ |

---

## 十二、飞书开放平台配置指南

### 12.1 创建自建应用

1. 访问 [飞书开放平台](https://open.feishu.cn/)
2. 进入开发者后台 → 创建企业自建应用
3. 填写应用名称、描述、图标

### 12.2 添加机器人能力

1. 在应用管理页面 → 添加应用能力 → 选择「机器人」
2. 创建应用版本
3. 填写版本信息并发布

### 12.3 获取凭证

1. 进入「凭证与基础信息」
2. 获取 `App ID` 和 `App Secret`

### 12.4 配置回调地址

1. 进入「事件与回调」
2. 设置请求 URL：`https://your-server.com/api/feishu/webhook/:appId`
3. 订阅事件：`im.message.receive_v1`

### 12.5 权限配置

根据需要配置以下权限：
- `im:message:send_as_bot` - 发送消息
- `im:message:read` - 读取消息
- `im:chat:read` - 读取群聊信息
- `docx:document:read` - 读取文档
- `docx:document:write` - 写入文档

---

## 十三、注意事项

1. **飞书 API 限制**：注意接口调用频率限制
2. **消息大小**：飞书消息内容最大 5000 字符
3. **卡片消息**：复杂交互建议使用卡片消息
4. **错误重试**：设计 API 调用失败的重试机制
5. **日志追踪**：记录完整消息流转日志便于排查
