# 前端开发规格说明

> 本文档定义前端应用的完整开发规格，包括技术栈、架构设计、组件规范等。

---

## 一、项目概述

### 1.1 目标

构建一个基于 React 19 + Ant Design 6.x 的前端应用，用于与 Agent 集群后端交互，支持多种 UI 类型（Chatbox、InputOnly、API、Autonomous）。

### 1.2 技术栈

| 类别 | 技术 | 版本 |
|------|------|------|
| 框架 | React | 19 |
| 语言 | TypeScript | 5.x |
| UI 组件库 | Ant Design | 6.x |
| 图标 | @ant-design/icons | 最新 |
| 状态管理 | Zustand | 最新 |
| 服务端状态 | React Query | 最新 |
| 路由 | React Router | 最新 |
| 构建工具 | Vite | 最新 |
| 代码检查 | ESLint | 最新 |
| 代码格式化 | Prettier | 最新 |

### 1.3 项目结构

```
frontend/
├── src/
│   ├── main.tsx                    # 入口文件
│   ├── App.tsx                     # 根组件
│   ├── api/                        # 通信层
│   │   ├── client.ts               # HTTP 客户端
│   │   ├── websocket.ts            # WebSocket 客户端
│   │   └── endpoints/              # API 端点定义
│   │       ├── agent.ts
│   │       ├── session.ts
│   │       ├── message.ts
│   │       ├── tool.ts
│   │       └── skill.ts
│   ├── adapters/                   # UI 适配器
│   │   ├── base.adapter.ts
│   │   ├── chatbox.adapter.ts
│   │   ├── input-only.adapter.ts
│   │   ├── api.adapter.ts
│   │   └── autonomous.adapter.ts
│   ├── components/                 # 组件
│   │   ├── ui/                     # 基础 UI 组件
│   │   ├── chat/                   # 聊天组件
│   │   ├── execution/              # 执行组件
│   │   └── layout/                 # 布局组件
│   ├── hooks/                      # 自定义 Hooks
│   ├── stores/                     # Zustand 状态管理
│   ├── types/                      # 类型定义
│   ├── styles/                     # 样式文件
│   └── pages/                      # 页面组件
├── package.json
├── tsconfig.json
├── vite.config.ts
└── Dockerfile
```

---

## 二、架构设计

### 2.1 分层架构

```
┌─────────────────────────────────────────────────────────────────┐
│                         页面层 (Pages)                          │
│   Chat页面 / Agent管理页面 / Session页面 / Tool页面 / Skill页面  │
└───────────────────────────┬─────────────────────────────────────┘
                            │ 调用
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│                      UI 适配层 (Adapters)                       │
│   ChatboxAdapter / InputOnlyAdapter / ApiAdapter                │
│   - 统一不同 UI 类型的交互方式                                    │
│   - 处理消息发送、流式接收、状态更新                              │
└───────────────────────────┬─────────────────────────────────────┘
                            │ 调用
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│                      通信层 (API)                               │
│   HTTP Client / WebSocket Client                                │
│   - 与后端服务实际交互                                           │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 UI 类型定义

| UI 类型 | 说明 | 使用场景 |
|---------|------|----------|
| chatbox | 对话框类型，支持多轮对话 | 智能助手、客服机器人、代码助手 |
| input_only | 纯输入框类型，单次交互 | 翻译工具、文本生成、数据处理 |
| api | API 类型，无用户界面 | 系统集成、自动化流程、后台任务 |
| autonomous | 自主服务类型，后台运行 | 监控告警、数据同步、自动报告 |

### 2.3 状态管理

- **Zustand**: 管理客户端状态（用户偏好、UI 状态）
- **React Query**: 管理服务端状态（Agent 列表、Session 数据）

---

## 三、通信接口

### 3.1 REST API 端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/agents` | GET/POST | Agent 列表/创建 |
| `/api/agents/:id` | GET/PUT/DELETE | Agent 详情/更新/删除 |
| `/api/sessions` | GET/POST | Session 列表/创建 |
| `/api/sessions/:id` | GET/DELETE | Session 详情/删除 |
| `/api/sessions/:id/messages` | GET/POST | 消息列表/发送消息 |
| `/api/tools` | GET/POST | Tool 列表/创建 |
| `/api/tools/:id` | GET/PUT/DELETE | Tool 详情/更新/删除 |
| `/api/skills` | GET/POST | Skill 列表/创建 |
| `/api/skills/:id` | GET/PUT/DELETE | Skill 详情/更新/删除 |
| `/api/skills/:id/execute` | POST | 执行 Skill |

### 3.2 WebSocket 消息格式

**客户端 → 服务端**:
```typescript
interface ClientMessage {
  type: 'user_input' | 'cancel';
  payload: {
    session_id: string;
    content?: string;
    execution_id?: string;
  };
}
```

**服务端 → 客户端**:
```typescript
interface ServerMessage {
  type: 'message' | 'streaming' | 'tool_call' | 'progress' | 'error';
  payload: {
    id: string;
    content?: string;
    chunk?: string;
    is_final?: boolean;
    tool_name?: string;
    status?: string;
    progress?: number;
    message?: string;
  };
}
```

---

## 四、组件规范

### 4.1 命名规范

- 组件文件：PascalCase（如 `MessageList.tsx`）
- 样式文件：与组件同名（如 `MessageList.module.css`）
- 类型文件：camelCase（如 `message.ts`）

### 4.2 组件结构

```typescript
/**
 * 组件说明
 * @param props - 组件属性
 */
export const ComponentName: React.FC<ComponentNameProps> = (props) => {
  // Hooks
  // State
  // Handlers
  // Render
  return (
    // JSX
  );
};
```

### 4.3 核心组件列表

| 组件 | 类型 | 说明 |
|------|------|------|
| Message | chat | 消息展示（用户/Agent/系统/错误） |
| MessageList | chat | 消息列表容器 |
| InputBox | chat | 用户输入框 |
| ChatBox | chat | 完整聊天界面 |
| Progress | execution | 执行进度展示 |
| ToolCall | execution | 工具调用展示 |
| Thinking | execution | 思考过程展示 |
| Header | layout | 顶部导航 |
| Sidebar | layout | 侧边导航 |
| Container | layout | 主内容容器 |

---

## 五、主题配置

### 5.1 主题模式

- light: 亮色主题
- dark: 暗色主题
- compact: 紧凑主题

### 5.2 Ant Design 主题定制

```typescript
const themeConfig = {
  token: {
    colorPrimary: '#1677FF',
    borderRadius: 6,
    fontSize: 14,
  },
};
```

---

## 六、国际化

支持语言：
- zh-CN（简体中文，默认）
- en-US（英语）

---

## 七、响应式设计

| 断点 | 宽度 | 布局 |
|------|------|------|
| mobile | < 576px | 单列布局 |
| tablet | 576px - 992px | 双列布局 |
| desktop | > 992px | 多列布局 |

---

## 八、开发阶段

| 阶段 | 内容 | 任务数 |
|------|------|--------|
| 阶段一 | 项目初始化与基础架构 | 5 |
| 阶段二 | 通信层 | 3 |
| 阶段三 | UI 适配器 | 4 |
| 阶段四 | 类型定义 | 6 |
| 阶段五 | 基础 UI 组件 | 4 |
| 阶段六 | 聊天组件 | 4 |
| 阶段七 | 执行组件 | 3 |
| 阶段八 | 布局组件 | 3 |
| 阶段九 | 页面 | 5 |
| 阶段十 | 集成测试 | 3 |
| **总计** | | **40** |
