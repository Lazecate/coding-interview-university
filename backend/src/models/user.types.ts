/**
 * 用户角色类型
 */
export type UserRole = 'user' | 'admin';

/**
 * 用户状态类型
 */
export type UserStatus = 'active' | 'disabled';

/**
 * 资源类型
 */
export type ResourceType = 
  | 'agents' 
  | 'agent-detail' 
  | 'tools' 
  | 'skills' 
  | 'knowledge' 
  | 'settings';

/**
 * 操作类型
 */
export type ActionType = 'view' | 'edit' | 'use';

/**
 * 用户基础信息
 */
export interface UserBasic {
  id: string;
  username: string;
  email?: string | null;
  displayName?: string | null;
  role: UserRole;
  status: UserStatus;
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 用户权限信息
 */
export interface UserPermission {
  id: string;
  userId: string;
  resource: ResourceType;
  action: ActionType;
  createdAt: Date;
}

/**
 * 创建用户请求
 */
export interface CreateUserRequest {
  username: string;
  password: string;
  email?: string;
  displayName?: string;
  role?: UserRole;
  permissions?: Array<{
    resource: ResourceType;
    action: ActionType;
  }>;
}

/**
 * 更新用户请求
 */
export interface UpdateUserRequest {
  email?: string;
  displayName?: string;
  role?: UserRole;
  status?: UserStatus;
}

/**
 * 修改密码请求
 */
export interface ChangePasswordRequest {
  oldPassword: string;
  newPassword: string;
}

/**
 * 重置密码请求
 */
export interface ResetPasswordRequest {
  newPassword: string;
}

/**
 * 登录请求
 */
export interface LoginRequest {
  username: string;
  password: string;
}

/**
 * 登录响应
 */
export interface LoginResponse {
  user: UserBasic;
  token: string;
}

/**
 * JWT Token 载荷
 */
export interface JwtPayload {
  userId: string;
  username: string;
  role: UserRole;
  permissions: Array<{
    resource: ResourceType;
    action: ActionType;
  }>;
  iat: number;
  exp: number;
}

/**
 * 认证用户信息（从 token 解析）
 */
export interface AuthUser {
  userId: string;
  username: string;
  role: UserRole;
  permissions: Array<{
    resource: ResourceType;
    action: ActionType;
  }>;
}

/**
 * 用户列表查询参数
 */
export interface UserListQuery {
  role?: UserRole;
  status?: UserStatus;
  skip?: number;
  take?: number;
}

/**
 * 用户列表响应
 */
export interface UserListResponse {
  items: UserBasic[];
  total: number;
}
