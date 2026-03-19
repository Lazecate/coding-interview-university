import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { userService, validatePassword } from '../../services/user.service.js';
import { authMiddleware, getRequestUser, isAdmin } from '../middleware/auth.js';
import type {
  CreateUserRequest,
  UpdateUserRequest,
  UserListQuery,
  ResourceType,
  ActionType,
} from '../../models/user.types.js';

/**
 * 用户管理路由（仅 Admin）
 */
export async function userRoutes(fastify: FastifyInstance) {
  // 所有路由都需要认证和管理员权限
  fastify.addHook('preHandler', authMiddleware);
  fastify.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    const user = getRequestUser(request);
    if (!isAdmin(user)) {
      return reply.code(403).send({
        success: false,
        error: '需要管理员权限',
      });
    }
  });

  /**
   * 获取用户列表
   */
  fastify.get('/api/users', async (request: FastifyRequest, reply: FastifyReply) => {
    const rawQuery = request.query as Record<string, string | undefined>;
    const query: UserListQuery = {
      role: rawQuery.role as UserListQuery['role'],
      status: rawQuery.status as UserListQuery['status'],
      skip: rawQuery.skip ? parseInt(rawQuery.skip, 10) : undefined,
      take: rawQuery.take ? parseInt(rawQuery.take, 10) : undefined,
    };
    const result = await userService.list(query);
    return reply.send({
      success: true,
      data: result,
    });
  });

  /**
   * 创建用户
   */
  fastify.post('/api/users', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = request.body as CreateUserRequest;
      const user = await userService.create(body);
      return reply.send({
        success: true,
        data: user,
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '创建用户失败',
      });
    }
  });

  /**
   * 获取用户详情
   */
  fastify.get('/api/users/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const user = await userService.getById(id);
    if (!user) {
      return reply.code(404).send({
        success: false,
        error: '用户不存在',
      });
    }
    return reply.send({
      success: true,
      data: user,
    });
  });

  /**
   * 更新用户
   */
  fastify.put('/api/users/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as UpdateUserRequest;
      const user = await userService.update(id, body);
      return reply.send({
        success: true,
        data: user,
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '更新用户失败',
      });
    }
  });

  /**
   * 更新用户状态（启用/禁用）
   */
  fastify.put('/api/users/:id/status', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as { status: 'active' | 'disabled' };
      
      if (!body.status || !['active', 'disabled'].includes(body.status)) {
        return reply.code(400).send({
          success: false,
          error: '无效的状态值',
        });
      }

      const user = await userService.updateStatus(id, body.status);
      return reply.send({
        success: true,
        data: user,
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '更新状态失败',
      });
    }
  });

  /**
   * 重置用户密码
   */
  fastify.put('/api/users/:id/password', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as { newPassword: string };

      if (!body.newPassword) {
        return reply.code(400).send({
          success: false,
          error: '新密码不能为空',
        });
      }

      if (!validatePassword(body.newPassword)) {
        return reply.code(400).send({
          success: false,
          error: '密码必须至少8位，且包含数字和字母',
        });
      }

      await userService.resetPassword(id, body.newPassword);
      return reply.send({
        success: true,
        message: '密码重置成功',
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '重置密码失败',
      });
    }
  });

  /**
   * 获取用户权限
   */
  fastify.get('/api/users/:id/permissions', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const permissions = await userService.getPermissions(id);
    return reply.send({
      success: true,
      data: permissions,
    });
  });

  /**
   * 更新用户权限
   */
  fastify.put('/api/users/:id/permissions', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as {
        permissions: Array<{ resource: ResourceType; action: ActionType }>;
      };

      await userService.updatePermissions(id, body.permissions || []);
      return reply.send({
        success: true,
        message: '权限更新成功',
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '更新权限失败',
      });
    }
  });

  /**
   * 删除用户
   */
  fastify.delete('/api/users/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string };
      const currentUser = getRequestUser(request);

      // 不能删除自己
      if (currentUser?.userId === id) {
        return reply.code(400).send({
          success: false,
          error: '不能删除自己的账号',
        });
      }

      await userService.delete(id);

      return reply.send({
        success: true,
        message: '用户已删除',
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: error.message || '删除用户失败',
      });
    }
  });
}
