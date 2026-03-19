import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { userService, validatePassword } from '../../services/user.service.js';
import { generateToken, authMiddleware, getRequestUser } from '../middleware/auth.js';
import type { 
  LoginRequest, 
  LoginResponse, 
  ChangePasswordRequest,
  UserBasic,
  ResourceType,
  ActionType,
} from '../../models/user.types.js';

/**
 * 认证路由
 */
export async function authRoutes(fastify: FastifyInstance) {
  /**
   * 用户登录
   */
  fastify.post('/api/auth/login', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = request.body as LoginRequest;
      const { username, password } = body;

      if (!username || !password) {
        return reply.code(400).send({
          success: false,
          error: '用户名和密码不能为空',
        });
      }

      // 验证登录
      const user = await userService.validateLogin(username, password);
      if (!user) {
        return reply.code(401).send({
          success: false,
          error: '用户名或密码错误',
        });
      }

      // 获取用户权限
      const permissions = await userService.getPermissions(user.id);

      // 生成 Token
      const token = generateToken(user, permissions.map(p => ({
        resource: p.resource as ResourceType,
        action: p.action as ActionType,
      })));

      return reply.send({
        success: true,
        data: {
          user,
          token,
        } as LoginResponse,
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '登录失败',
      });
    }
  });

  /**
   * 获取当前用户信息
   */
  fastify.get('/api/auth/me', { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const user = getRequestUser(request);
    if (!user) {
      return reply.code(401).send({
        success: false,
        error: '未认证',
      });
    }

    const userInfo = await userService.getById(user.userId);
    if (!userInfo) {
      return reply.code(404).send({
        success: false,
        error: '用户不存在',
      });
    }

    return reply.send({
      success: true,
      data: userInfo as UserBasic,
    });
  });

  /**
   * 修改密码
   */
  fastify.post('/api/auth/change-password', { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getRequestUser(request);
      if (!user) {
        return reply.code(401).send({
          success: false,
          error: '未认证',
        });
      }

      const body = request.body as ChangePasswordRequest;
      const { oldPassword, newPassword } = body;

      if (!oldPassword || !newPassword) {
        return reply.code(400).send({
          success: false,
          error: '旧密码和新密码不能为空',
        });
      }

      await userService.changePassword(user.userId, oldPassword, newPassword);

      return reply.send({
        success: true,
        message: '密码修改成功',
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '密码修改失败',
      });
    }
  });

  /**
   * 获取当前用户权限
   */
  fastify.get('/api/auth/me/permissions', { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const user = getRequestUser(request);
    if (!user) {
      return reply.code(401).send({
        success: false,
        error: '未认证',
      });
    }

    const permissions = await userService.getPermissions(user.userId);

    return reply.send({
      success: true,
      data: permissions,
    });
  });
}
