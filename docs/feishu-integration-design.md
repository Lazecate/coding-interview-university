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

## 十三、飞书交互式卡片消息

### 13.1 卡片消息概述

飞书交互式卡片（Interactive Card）是一种富媒体消息格式，支持：

| 特性 | 说明 |
|------|------|
| **富文本展示** | 支持 Markdown、标题、分割线等 |
| **交互按钮** | 支持跳转链接、触发回调等 |
| **主题颜色** | blue/green/red/orange 等多种主题 |
| **宽屏模式** | 适配桌面端宽屏显示 |

### 13.2 卡片消息结构

```typescript
interface FeishuInteractiveCard {
  config: {
    wide_screen_mode: boolean;  // 宽屏模式
  };
  header?: {
    template: string;           // 主题颜色：blue/green/red/orange等
    title: {
      tag: 'plain_text';
      content: string;
    };
  };
  elements: CardElement[];      // 卡片元素数组
}

type CardElement = 
  | { tag: 'markdown'; content: string; }
  | { tag: 'div'; text: { tag: 'lark_md'; content: string; }; }
  | { tag: 'hr'; }
  | { tag: 'action'; actions: CardAction[]; }
  | { tag: 'note'; elements: CardElement[]; };

interface CardAction {
  tag: 'button';
  text: { tag: 'plain_text'; content: string; };
  type: 'primary' | 'default' | 'danger';
  url?: string;                 // 跳转链接
  value?: Record<string, unknown>;  // 回调数据
}
```

### 13.3 Markdown 转换为卡片元素

由于飞书卡片不支持直接渲染 Markdown，需要将 Markdown 转换为卡片元素：

```typescript
/**
 * 将 Markdown 文本转换为飞书卡片元素数组
 * @param text Markdown 文本
 * @returns 飞书卡片元素数组
 */
function convertMarkdownToCardElements(text: string): any[] {
  const lines = text.split('\n');
  const elements: any[] = [];
  let currentMarkdown = '';
  
  for (const line of lines) {
    // 检测 Markdown 标题（# 到 ######）
    const headerMatch = line.match(/^(#{1,6})\s+(.+)$/);
    
    if (headerMatch) {
      // 如果有累积的 Markdown 内容，先添加
      if (currentMarkdown.trim()) {
        elements.push({
          tag: 'markdown',
          content: currentMarkdown.trim(),
        });
        currentMarkdown = '';
      }
      
      // 添加标题组件（使用加粗样式）
      const titleText = headerMatch[2];
      elements.push({
        tag: 'div',
        text: {
          tag: 'lark_md',
          content: `**${titleText}**`,
        },
      });
    } else {
      // 累积普通 Markdown 内容
      currentMarkdown += line + '\n';
    }
  }
  
  // 添加剩余的 Markdown 内容
  if (currentMarkdown.trim()) {
    elements.push({
      tag: 'markdown',
      content: currentMarkdown.trim(),
    });
  }
  
  return elements;
}
```

### 13.4 构建完整卡片

```typescript
/**
 * 构建飞书交互式卡片消息
 * @param text Markdown 文本
 * @param title 可选的卡片标题
 * @param template 主题颜色（默认蓝色）
 * @returns JSON 字符串格式的卡片内容
 */
function buildInteractiveCard(
  text: string,
  title?: string,
  template: string = 'blue'
): string {
  const elements = convertMarkdownToCardElements(text);
  
  const card: any = {
    config: {
      wide_screen_mode: true,
    },
    elements: elements,
  };

  // 如果有标题，添加 header
  if (title) {
    card.header = {
      template: template,  // blue/green/red/orange/purple/indigo/cyan/watsapp
      title: {
        tag: 'plain_text',
        content: title,
      },
    };
  }

  return JSON.stringify(card);
}
```

### 13.5 使用示例

**发送简单文本卡片：**

```typescript
await httpClient.im.v1.message.create({
  params: { receive_id_type: 'chat_id' },
  data: {
    receive_id: 'oc_xxx',
    msg_type: 'interactive',
    content: buildInteractiveCard('这是一条消息', '📢 通知', 'blue'),
  },
});
```

**发送带按钮的卡片：**

```typescript
const card = {
  config: { wide_screen_mode: true },
  header: {
    template: 'green',
    title: { tag: 'plain_text', content: '📄 文档已生成' },
  },
  elements: [
    {
      tag: 'div',
      text: { tag: 'lark_md', content: '**项目计划书**' },
    },
    {
      tag: 'action',
      actions: [
        {
          tag: 'button',
          text: { tag: 'plain_text', content: '查看文档' },
          type: 'primary',
          url: 'https://feishu.cn/docx/xxx',
        },
      ],
    },
  ],
};

await httpClient.im.v1.message.create({
  params: { receive_id_type: 'chat_id' },
  data: {
    receive_id: 'oc_xxx',
    msg_type: 'interactive',
    content: JSON.stringify(card),
  },
});
```

### 13.6 主题颜色对照表

| 颜色 | template 值 | 适用场景 |
|------|------------|----------|
| 🔵 蓝色 | `blue` | 默认、普通通知 |
| 🟢 绿色 | `green` | 成功、完成 |
| 🔴 红色 | `red` | 错误、警告 |
| 🟠 橙色 | `orange` | 处理中、提醒 |
| 🟣 紫色 | `purple` | 特殊标记 |
| 🔷 靛蓝 | `indigo` | 信息提示 |
| 🩵 青色 | `cyan` | 次要信息 |

### 13.7 长文本处理策略

飞书消息内容最大 5000 字符，长文本需要特殊处理：

```typescript
const DOC_THRESHOLD = 500;  // 触发文档生成的阈值

if (fullResponse.length > DOC_THRESHOLD) {
  // 1. 先发送预览（前500字符）
  const previewText = fullResponse.substring(0, DOC_THRESHOLD);
  await sendCard(buildInteractiveCard(previewText));
  
  // 2. 提示正在生成文档
  await sendCard(buildInteractiveCard(
    '回复内容较长，正在生成飞书文档...', 
    '生成文档中', 
    'orange'
  ));
  
  // 3. 创建飞书文档
  const docResult = await createDocument(title, fullResponse);
  
  // 4. 发送文档链接卡片
  await sendCard(buildDocumentPreviewCard(title, docUrl));
} else {
  // 短文本直接发送卡片
  await sendCard(buildInteractiveCard(fullResponse));
}
```


## 十四、关键词触发 Mention 功能

### 14.1 功能概述

在飞书群聊场景中，支持通过关键词触发自动 @ 指定用户或机器人的功能。当用户发送的消息包含特定关键词（如 `@@跟进`）时，Agent 回复会自动 @ 预配置的用户或机器人。

### 14.2 配置结构

```typescript
interface FeishuMentionConfig {
  /** 是否启用 Mention 功能 */
  enabled: boolean;
  /** 触发关键词列表，如 ["@@跟进", "@@提醒"] */
  keywords: string[];
  /** 需要 @ 的用户 Open ID 列表（人类用户，格式：ou_xxx） */
  userOpenIds?: string[];
  /** 需要 @ 的机器人 Open ID 列表（机器人，格式：cli_xxx） */
  botOpenIds?: string[];
}
```

### 14.3 前端配置界面

在 Agent 的飞书配置 Tab 中，当启用飞书机器人后，显示 Mention 配置区域：

| 配置项 | 说明 |
|--------|------|
| 启用 Mention 功能 | 开关，控制是否启用关键词触发 |
| 触发关键词 | 逗号分隔的关键词列表，如 `@@跟进, @@提醒` |
| 用户 Open ID | 逗号分隔的用户 Open ID（人类用户），如 `ou_xxxxx, ou_yyyyy` |
| 机器人 Open ID | 逗号分隔的机器人 Open ID，如 `cli_xxxxx, cli_yyyyy` |

### 14.4 工作流程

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

### 14.5 关键词检测逻辑   

```typescript
/**
 * 检测消息是否包含触发关键词
 * @param message 消息内容
 * @param config Mention 配置
 * @returns 匹配结果：是否匹配、匹配的关键词、清理后的消息
 */
function detectMentionKeyword(
  message: string,
  config?: FeishuMentionConfig
): { matched: boolean; keyword?: string; cleanedMessage: string } {
  if (!config?.enabled || !config.keywords?.length) {
    return { matched: false, cleanedMessage: message };
  }

  for (const keyword of config.keywords) {
    if (message.includes(keyword)) {
      const cleanedMessage = message.replace(keyword, '').trim();
      return { matched: true, keyword, cleanedMessage };
    }
  }

  return { matched: false, cleanedMessage: message };
}
```

### 14.6 构建 Mention 文本

飞书消息中使用 `<at user_id="ou_xxx"></at>` 格式来 @ 用户：

```typescript
/**
 * 构建 Mention 文本（用于飞书消息中 @ 用户）
 * @param userOpenIds 用户 Open ID 列表
 * @returns Mention 文本
 */
function buildMentionText(userOpenIds: string[]): string {
  if (!userOpenIds?.length) {
    return '';
  }

  return userOpenIds
    .map(openId => `<at user_id="${openId}"></at>`)
    .join(' ');
}
```

### 14.7 卡片消息中的 Mention

在交互式卡片中，mention 文本需要作为独立的 div 元素添加到卡片开头：

```typescript
/**
 * 构建带 Mention 的卡片元素
 * @param text 原始文本
 * @param mentionText Mention 文本
 * @returns 卡片元素数组
 */
function buildCardElementsWithMention(text: string, mentionText: string): any[] {
  const elements = convertMarkdownToCardElements(text);
  
  if (mentionText) {
    elements.unshift({
      tag: 'div',
      text: {
        tag: 'lark_md',
        content: mentionText,
      },
    });
  }
  
  return elements;
}
```

### 14.8 配置存储

Mention 配置存储在 Agent 表的 `feishuMention` 字段（JSON 类型）：

```sql
-- 数据库字段
feishuMention Json?
```

### 14.9 使用示例

**示例 1：@ 人类用户**

配置：
- 触发关键词：`@@跟进`
- 用户 Open ID：`ou_manager001, ou_leader002`

用户发送：
```
@@跟进 帮我写一份项目周报
```

Agent 回复：
```
<at user_id="ou_manager001"></at> <at user_id="ou_leader002"></at>

好的，我来帮你写一份项目周报...

[周报内容]
```

**示例 2：@ 机器人**

配置：
- 触发关键词：`@@转交`
- 机器人 Open ID：`cli_bot001`（另一个 Agent 的机器人）

用户发送：
```
@@转交 这个问题需要技术支持
```

Agent 回复：
```
<at user_id="cli_bot001"></at>

已转交给技术支持机器人处理...
```

**示例 3：同时 @ 用户和机器人**

配置：
- 触发关键词：`@@紧急`
- 用户 Open ID：`ou_manager001`
- 机器人 Open ID：`cli_bot001`

用户发送：
```
@@紧急 系统出现严重故障
```

Agent 回复：
```
<at user_id="ou_manager001"></at> <at user_id="cli_bot001"></at>

已通知管理员和技术支持机器人...
```

### 14.10 注意事项

1. **关键词精确匹配**：当前实现使用精确匹配，区分大小写和字符类型。例如 `@@FollowUp` 和 `@@followup` 视为不同关键词，英文 `@` 和中文 `＠` 也视为不同字符
2. **多关键词匹配**：只要匹配任意一个关键词即触发，只移除第一个匹配的关键词
3. **Open ID 获取**：
   - 用户 Open ID：飞书开放平台 → 用户管理
   - 机器人 Open ID：飞书开放平台 → 应用详情
4. **权限要求**：机器人需要有发送消息和 @ 用户的权限
