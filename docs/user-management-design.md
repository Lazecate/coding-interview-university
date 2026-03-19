# 用户管理设计方案

## 一、概述

本文档描述 Utenon 平台的用户管理系统设计方案，包括用户认证、权限控制、角色管理等功能。

## 二、数据库设计

### 2.1 User 表（用户表）

| 字段 | 类型 | 说明 |
|-----|------|------|
| id | String | 主键，cuid |
| username | String | 用户名，唯一 |
| password | String | 密码，bcrypt 加密存储 |
| email | String? | 邮箱，唯一（可选） |
| displayName | String? | 显示名称 |
| role | String | 角色：user \| admin |
| status | String | 状态：active \| disabled |
| lastLoginAt | DateTime? | 最后登录时间 |
| createdAt | DateTime | 创建时间 |
| updatedAt | DateTime | 更新时间 |

### 2.2 UserPermission 表（用户权限表）

| 字段 | 类型 | 说明 |
|-----|------|------|
| id | String | 主键，cuid |
| userId | String | 用户ID，外键 |
| resource | String | 资源名称 |
| action | String | 操作类型 |
| createdAt | DateTime | 创建时间 |

**唯一约束**：`(userId, resource, action)`

## 三、权限模型

### 3.1 资源与操作定义

| 资源 | 操作 | 说明 |
|-----|------|------|
| `agents` | `view` | 查看 Agent 列表 |
| `agents` | `edit` | 编辑/创建/删除 Agent |
| `agent-detail` | `view` | 查看 Agent 详情页面 |
| `agent-detail` | `use` | 使用 Agent 对话功能 |
| `tools` | `view` | 查看工具列表 |
| `tools` | `edit` | 创建/编辑/删除工具 |
| `skills` | `view` | 查看技能列表 |
| `skills` | `edit` | 创建/编辑/删除技能 |
| `knowledge` | `view` | 查看知识库 |
| `knowledge` | `edit` | 管理知识库文档 |
| `settings` | `view` | 访问服务设置（仅 Admin） |

### 3.2 角色默认权限

#### Admin 角色
- 所有资源的完整权限
- 用户管理权限（创建用户、禁用用户、重置密码、分配权限）
- 服务设置访问权限

#### User 角色
- 初始默认权限由 Admin 配置
- 建议默认权限：
  - `agents:view` - 查看 Agent 列表
  - `agent-detail:view` - 查看 Agent 详情
  - `agent-detail:use` - 使用 Agent 对话
  - `tools:view` - 查看工具列表
  - `skills:view` - 查看技能列表
  - `knowledge:view` - 查看知识库
  - `knowledge:edit` - 管理知识库文档

### 3.3 权限组合示例

| 用户类型 | agents:view | agents:edit | agent-detail:view | agent-detail:use |
|---------|-------------|-------------|-------------------|------------------|
| 管理员 | ✅ | ✅ | ✅ | ✅ |
| 普通用户A | ✅ | ❌ | ✅ | ✅ |
| 普通用户B | ✅ | ❌ | ✅ | ❌（只能查看，不能对话）|
| 普通用户C | ❌ | ❌ | ❌ | ❌（完全无权限）|

## 四、后端 API 设计

### 4.1 认证相关 API

| 接口 | 方法 | 说明 | 权限 |
|-----|------|------|------|
| `/api/auth/login` | POST | 用户登录，返回 JWT token | 无需认证 |
| `/api/auth/logout` | POST | 用户登出 | 需认证 |
| `/api/auth/me` | GET | 获取当前登录用户信息 | 需认证 |
| `/api/auth/change-password` | POST | 修改当前用户密码 | 需认证 |

### 4.2 用户管理 API（仅 Admin）

| 接口 | 方法 | 说明 |
|-----|------|------|
| `/api/users` | GET | 获取用户列表 |
| `/api/users` | POST | 创建用户 |
| `/api/users/:id` | GET | 获取用户详情 |
| `/api/users/:id` | PUT | 更新用户信息 |
| `/api/users/:id/status` | PUT | 启用/禁用用户 |
| `/api/users/:id/password` | PUT | 重置用户密码 |
| `/api/users/:id/permissions` | GET | 获取用户权限 |
| `/api/users/:id/permissions` | PUT | 更新用户权限 |

## 五、前端设计

### 5.1 新增页面

| 页面 | 路由 | 说明 |
|-----|------|------|
| 登录页 | `/login` | 用户登录页面 |
| 用户管理页 | `/users` | Admin 专用，管理用户和权限 |

### 5.2 菜单权限控制

**普通用户菜单（根据权限动态显示）：**
- Agent 管理（需 `agents:view` 权限）
- 工具管理（需 `tools:view` 权限）
- 技能管理（需 `skills:view` 权限）
- 知识库（需 `knowledge:view` 权限）

**Admin 用户额外菜单：**
- 用户管理（admin 角色专属）
- 服务设置（仅 admin 可访问）

### 5.3 登录态管理

- 使用 **JWT Token** 存储在 **localStorage**
- Token 包含：userId, username, role, permissions
- 前端使用 **Zustand** 管理登录状态
- 每次请求携带 Token，后端验证

### 5.4 路由守卫

```
未登录 → 重定向到 /login
已登录但无权限 → 显示 403 无权限页面
已登录且有权限 → 正常访问
```

## 六、安全设计

### 6.1 密码安全
- 使用 bcrypt 加密，不存储明文
- 密码规则：最少 8 位，必须包含数字和字母

### 6.2 Token 安全
- JWT 过期时间：7 天
- Token 存储在 localStorage
- 每次请求携带 Token 进行验证

### 6.3 接口安全
- 所有 API 都需要验证 Token（登录接口除外）
- 敏感操作需要验证权限

## 七、初始数据

### 7.1 默认 Admin 账号

通过数据库种子数据创建初始 admin 账号：

| 字段 | 值 |
|-----|------|
| username | admin |
| password | admin123（首次登录后建议修改） |
| role | admin |
| status | active |

**注意**：也支持直接在数据库中添加 admin 账号，密码需要使用 bcrypt 加密。

### 7.2 默认权限数据

Admin 角色自动拥有所有权限，无需在 UserPermission 表中配置。

## 八、实现步骤

### 8.1 数据库层
1. 添加 User 和 UserPermission 表到 Prisma Schema
2. 执行数据库迁移
3. 创建种子数据（初始 admin 账号）

### 8.2 后端层
1. 安装依赖：bcrypt, jsonwebtoken
2. 创建用户类型定义
3. 实现认证中间件（JWT 验证）
4. 实现权限中间件（权限检查）
5. 实现认证 API（登录、登出、获取用户信息、修改密码）
6. 实现用户管理 API（CRUD、权限管理）

### 8.3 前端层
1. 创建登录页面
2. 创建用户管理页面
3. 实现登录态管理（Zustand Store）
4. 实现路由守卫
5. 更新侧边栏菜单（根据权限动态显示）
6. 更新各页面权限控制（按钮、操作等）

## 九、文件结构

### 9.1 后端新增文件

```
backend/
├── prisma/
│   └── schema.prisma          # 添加 User, UserPermission 模型
├── src/
│   ├── models/
│   │   └── user.types.ts      # 用户相关类型定义
│   ├── services/
│   │   └── user.service.ts    # 用户服务
│   ├── api/
│   │   └── routes/
│   │       ├── auth.ts        # 认证路由
│   │       └── user.ts        # 用户管理路由
│   └── api/
│       └── middleware/
│           ├── auth.ts        # 认证中间件
│           └── permission.ts  # 权限中间件
```

### 9.2 前端新增文件

```
frontend/
├── src/
│   ├── pages/
│   │   ├── LoginPage.tsx      # 登录页面
│   │   └── UserPage.tsx       # 用户管理页面
│   ├── stores/
│   │   └── authStore.ts       # 认证状态管理
│   ├── api/
│   │   └── endpoints/
│   │       ├── auth.ts        # 认证 API
│   │       └── user.ts        # 用户管理 API
│   └── components/
│       └── layout/
│           └── PrivateRoute.tsx  # 路由守卫组件
```

## 十、注意事项

1. **Agent 级别权限**：暂不实现细粒度的 Agent 级别权限控制，后续根据 Agent 发布方式调整。

2. **密码重置**：Admin 可以重置任意用户密码，用户可以修改自己的密码。

3. **账号禁用**：禁用账号后，该用户无法登录，已登录用户 Token 在过期前仍有效。

4. **权限缓存**：权限信息存储在 JWT Token 中，修改权限后需要用户重新登录才能生效。
