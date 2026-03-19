import type { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import type { 
  AuthUser, 
  JwtPayload, 
  ResourceType, 
  ActionType,
  UserRole 
} from '../../models/user.types.js';

const JWT_SECRET = process.env.JWT_SECRET || 'utenon-jwt-secret-key-2024';
const JWT_EXPIRES_IN = '7d';

/**
 * 生成 JWT Token
 * @param user 用户信息
 * @param permissions 用户权限列表
 * @returns JWT Token
 */
export function generateToken(
  user: { id: string; username: string; role: UserRole },
  permissions: Array<{ resource: ResourceType; action: ActionType }>
): string {
  const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
    userId: user.id,
    username: user.username,
    role: user.role,
    permissions,
  };

  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * 验证 JWT Token
 * @param token JWT Token
 * @returns 解析后的用户信息
 */
export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * 从请求头提取 Token
 * @param request Fastify 请求对象
 * @returns Token 或 null
 */
export function extractToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7);
}

/**
 * 认证中间件
 * 验证 JWT Token 并将用户信息注入请求对象
 */
export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const token = extractToken(request);

  if (!token) {
    reply.code(401).send({
      success: false,
      error: '未提供认证令牌',
    });
    return;
  }

  const payload = verifyToken(token);

  if (!payload) {
    reply.code(401).send({
      success: false,
      error: '无效或过期的令牌',
    });
    return;
  }

  // 将用户信息挂载到请求对象
  (request as any).user = {
    userId: payload.userId,
    username: payload.username,
    role: payload.role,
    permissions: payload.permissions,
  } as AuthUser;
}

/**
 * 可选认证中间件
 * 如果提供了 Token 则验证，否则继续
 */
export async function optionalAuthMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const token = extractToken(request);

  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      (request as any).user = {
        userId: payload.userId,
        username: payload.username,
        role: payload.role,
        permissions: payload.permissions,
      } as AuthUser;
    }
  }
}

/**
 * 获取请求中的用户信息
 * @param request Fastify 请求对象
 * @returns 用户信息或 null
 */
export function getRequestUser(request: FastifyRequest): AuthUser | null {
  return (request as any).user || null;
}

/**
 * 检查用户是否为管理员
 * @param user 用户信息
 * @returns 是否为管理员
 */
export function isAdmin(user: AuthUser | null): boolean {
  return user?.role === 'admin';
}
