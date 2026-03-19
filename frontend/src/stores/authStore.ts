/**
 * 认证状态管理
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserBasic, AuthUser, ResourceType, ActionType } from '../types/user';

interface AuthState {
  user: UserBasic | null;
  token: string | null;
  permissions: Array<{ resource: ResourceType; action: ActionType }>;
  isAuthenticated: boolean;
  setAuth: (user: UserBasic, token: string, permissions: Array<{ resource: ResourceType; action: ActionType }>) => void;
  clearAuth: () => void;
  hasPermission: (resource: ResourceType, action: ActionType) => boolean;
  isAdmin: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      permissions: [],
      isAuthenticated: false,

      setAuth: (user, token, permissions) => {
        set({
          user,
          token,
          permissions,
          isAuthenticated: true,
        });
      },

      clearAuth: () => {
        set({
          user: null,
          token: null,
          permissions: [],
          isAuthenticated: false,
        });
      },

      hasPermission: (resource, action) => {
        const state = get();
        if (state.user?.role === 'admin') return true;
        return state.permissions.some(
          (p) => p.resource === resource && p.action === action
        );
      },

      isAdmin: () => {
        return get().user?.role === 'admin';
      },
    }),
    {
      name: 'utenon-auth',
    }
  )
);
