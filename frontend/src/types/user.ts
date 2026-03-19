/**
 * 用户相关类型定义
 */

export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'disabled';
export type ResourceType = 'agents' | 'agent-detail' | 'tools' | 'skills' | 'knowledge' | 'settings';
export type ActionType = 'view' | 'edit' | 'use';

export interface UserBasic {
  id: string;
  username: string;
  email?: string | null;
  displayName?: string | null;
  role: UserRole;
  status: UserStatus;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserPermission {
  id: string;
  userId: string;
  resource: ResourceType;
  action: ActionType;
  createdAt: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: UserBasic;
  token: string;
}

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

export interface UpdateUserRequest {
  email?: string;
  displayName?: string;
  role?: UserRole;
  status?: UserStatus;
}

export interface UserListQuery {
  role?: UserRole;
  status?: UserStatus;
  skip?: number;
  take?: number;
}

export interface UserListResponse {
  items: UserBasic[];
  total: number;
}

export interface AuthUser {
  userId: string;
  username: string;
  role: UserRole;
  permissions: Array<{
    resource: ResourceType;
    action: ActionType;
  }>;
}
