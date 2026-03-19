import type { FastifyRequest, FastifyReply } from 'fastify';
import { getRequestUser, isAdmin } from './auth.js';
import type { ResourceType, ActionType } from '../../models/user.types.js';

/**
 * 检查用户是否拥有指定权限
 * @param user 用户信息
 * @param resource 资源类型
 * @param action 操作类型
 * @returns 是否有权限
 */
export function hasPermission(
  user: { role: string; permissions: Array<{ resource: string; action: string }> } | null,
  resource: ResourceType,
  action: ActionType
): boolean {
  if (!user) return false;

  // Admin 拥有所有权限
  if (user.role === 'admin') return true;

  // 检查用户权限列表
  return user.permissions.some(
    (p) => p.resource === resource && p.action === action
  );
}

/**
 * 创建权限检查中间件
 * @param resource 资源类型
 * @param action 操作类型
 * @returns Fastify 中间件
 */
export function requirePermission(resource: ResourceType, action: ActionType) {
  return async function permissionMiddleware(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    const user = getRequestUser(request);

    if (!user) {
      reply.code(401).send({
        success: false,
        error: '未认证',
      });
      return;
    }

    if (!hasPermission(user, resource, action)) {
      reply.code(403).send({
        success: false,
        error: '无权限访问此资源',
      });
      return;
    }
  };
}

/**
 * 要求管理员权限的中间件
 */
export async function requireAdminMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const user = getRequestUser(request);

  if (!user) {
    reply.code(401).send({
      success: false,
      error: '未认证',
    });
    return;
  }

  if (!isAdmin(user)) {
    reply.code(403).send({
      success: false,
      error: '需要管理员权限',
    });
    return;
  }
}

/**
 * 资源权限映射
 * 用于路由自动权限检查
 */
export const ROUTE_PERMISSIONS: Record<string, { resource: ResourceType; action: ActionType }> = {
  // Agent 相关
  'GET:/api/agents': { resource: 'agents', action: 'view' },
  'POST:/api/agents': { resource: 'agents', action: 'edit' },
  'PUT:/api/agents': { resource: 'agents', action: 'edit' },
  'DELETE:/api/agents': { resource: 'agents', action: 'edit' },
  'GET:/api/agent': { resource: 'agent-detail', action: 'view' },
  'POST:/api/agent': { resource: 'agent-detail', action: 'use' },

  // Tool 相关
  'GET:/api/tools': { resource: 'tools', action: 'view' },
  'POST:/api/tools': { resource: 'tools', action: 'edit' },
  'PUT:/api/tools': { resource: 'tools', action: 'edit' },
  'DELETE:/api/tools': { resource: 'tools', action: 'edit' },

  // Skill 相关
  'GET:/api/skills': { resource: 'skills', action: 'view' },
  'POST:/api/skills': { resource: 'skills', action: 'edit' },
  'PUT:/api/skills': { resource: 'skills', action: 'edit' },
  'DELETE:/api/skills': { resource: 'skills', action: 'edit' },

  // Knowledge 相关
  'GET:/api/knowledge-bases': { resource: 'knowledge', action: 'view' },
  'POST:/api/knowledge-bases': { resource: 'knowledge', action: 'edit' },
  'PUT:/api/knowledge-bases': { resource: 'knowledge', action: 'edit' },
  'DELETE:/api/knowledge-bases': { resource: 'knowledge', action: 'edit' },

  // Settings 相关（仅 Admin）
  'GET:/api/llm-providers': { resource: 'settings', action: 'view' },
  'POST:/api/llm-providers': { resource: 'settings', action: 'view' },
  'PUT:/api/llm-providers': { resource: 'settings', action: 'view' },
  'DELETE:/api/llm-providers': { resource: 'settings', action: 'view' },
};

/**
 * 根据路由自动检查权限
 * @param request Fastify 请求对象
 * @param reply Fastify 响应对象
 */
export async function autoPermissionMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const user = getRequestUser(request);

  // 未登录用户跳过权限检查（由 authMiddleware 处理）
  if (!user) return;

  // Admin 跳过权限检查
  if (user.role === 'admin') return;

  const method = request.method;
  const path = request.url;

  // 查找匹配的权限规则
  for (const [key, permission] of Object.entries(ROUTE_PERMISSIONS)) {
    const [reqMethod, reqPath] = key.split(':');
    if (method === reqMethod && path.startsWith(reqPath)) {
      if (!hasPermission(user, permission.resource, permission.action)) {
        reply.code(403).send({
          success: false,
          error: '无权限访问此资源',
        });
        return;
      }
      break;
    }
  }
}
