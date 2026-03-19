/**
 * 认证相关 API
 */
import { httpClient } from '../client';
import type {
  LoginRequest,
  LoginResponse,
  UserBasic,
  UserListQuery,
  UserListResponse,
  CreateUserRequest,
  UpdateUserRequest,
  UserPermission,
} from '../../types/user';

export const authApi = {
  /**
   * 用户登录
   */
  login: (data: LoginRequest) =>
    httpClient.post<{ success: boolean; data: LoginResponse }>('/api/auth/login', data).then(r => r.data.data),

  /**
   * 获取当前用户信息
   */
  getCurrentUser: () =>
    httpClient.get<{ success: boolean; data: UserBasic }>('/api/auth/me').then(r => r.data.data),

  /**
   * 修改密码
   */
  changePassword: (oldPassword: string, newPassword: string) =>
    httpClient.post<{ success: boolean; message: string }>('/api/auth/change-password', { oldPassword, newPassword }),

  /**
   * 获取当前用户权限
   */
  getCurrentUserPermissions: () =>
    httpClient.get<{ success: boolean; data: UserPermission[] }>('/api/auth/me/permissions').then(r => r.data.data),
};

export const userApi = {
  /**
   * 获取用户列表
   */
  list: (query?: UserListQuery) => {
    const params: Record<string, string | number> = {};
    if (query?.role) params.role = query.role;
    if (query?.status) params.status = query.status;
    if (query?.skip !== undefined) params.skip = query.skip;
    if (query?.take !== undefined) params.take = query.take;
    return httpClient.get<{ success: boolean; data: UserListResponse }>('/api/users', { params }).then(r => r.data.data);
  },

  /**
   * 创建用户
   */
  create: (data: CreateUserRequest) =>
    httpClient.post<{ success: boolean; data: UserBasic }>('/api/users', data).then(r => r.data.data),

  /**
   * 获取用户详情
   */
  getById: (id: string) =>
    httpClient.get<{ success: boolean; data: UserBasic }>(`/api/users/${id}`).then(r => r.data.data),

  /**
   * 更新用户
   */
  update: (id: string, data: UpdateUserRequest) =>
    httpClient.put<{ success: boolean; data: UserBasic }>(`/api/users/${id}`, data).then(r => r.data.data),

  /**
   * 更新用户状态
   */
  updateStatus: (id: string, status: 'active' | 'disabled') =>
    httpClient.put<{ success: boolean; data: UserBasic }>(`/api/users/${id}/status`, { status }).then(r => r.data.data),

  /**
   * 重置用户密码
   */
  resetPassword: (id: string, newPassword: string) =>
    httpClient.put<{ success: boolean; message: string }>(`/api/users/${id}/password`, { newPassword }),

  /**
   * 获取用户权限
   */
  getPermissions: (id: string) =>
    httpClient.get<{ success: boolean; data: UserPermission[] }>(`/api/users/${id}/permissions`).then(r => r.data.data),

  /**
   * 更新用户权限
   */
  updatePermissions: (id: string, permissions: Array<{ resource: string; action: string }>) =>
    httpClient.put<{ success: boolean; message: string }>(`/api/users/${id}/permissions`, { permissions }),

  /**
   * 删除用户
   */
  delete: (id: string) =>
    httpClient.delete<{ success: boolean; message: string }>(`/api/users/${id}`),
};
