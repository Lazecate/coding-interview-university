import { prisma } from '../config/database.js';
import bcrypt from 'bcrypt';
import type {
  UserBasic,
  UserPermission,
  CreateUserRequest,
  UpdateUserRequest,
  UserListQuery,
  UserListResponse,
  ResourceType,
  ActionType,
} from '../models/user.types.js';

/**
 * 密码验证正则：至少8位，包含数字和字母
 */
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&]{8,}$/;

/**
 * 验证密码强度
 * @param password 密码
 * @returns 是否有效
 */
export function validatePassword(password: string): boolean {
  return PASSWORD_REGEX.test(password);
}

/**
 * 用户服务
 */
export class UserService {
  /**
   * 创建用户
   */
  async create(data: CreateUserRequest): Promise<UserBasic> {
    // 检查用户名是否已存在
    const existing = await prisma.user.findUnique({
      where: { username: data.username },
    });

    if (existing) {
      throw new Error('用户名已存在');
    }

    // 验证密码强度
    if (!validatePassword(data.password)) {
      throw new Error('密码必须至少8位，且包含数字和字母');
    }

    // 加密密码
    const hashedPassword = await bcrypt.hash(data.password, 10);

    // 创建用户
    const user = await prisma.user.create({
      data: {
        username: data.username,
        password: hashedPassword,
        email: data.email,
        displayName: data.displayName,
        role: data.role || 'user',
        status: 'active',
      },
    });

    // 创建权限
    if (data.permissions && data.permissions.length > 0) {
      await prisma.userPermission.createMany({
        data: data.permissions.map((p) => ({
          userId: user.id,
          resource: p.resource,
          action: p.action,
        })),
      });
    }

    return this.toBasic(user);
  }

  /**
   * 获取用户列表
   */
  async list(query: UserListQuery): Promise<UserListResponse> {
    const where: any = {};

    if (query.role) {
      where.role = query.role;
    }

    if (query.status) {
      where.status = query.status;
    }

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      items: items.map(this.toBasic),
      total,
    };
  }

  /**
   * 获取用户详情
   */
  async getById(id: string): Promise<UserBasic | null> {
    const user = await prisma.user.findUnique({
      where: { id },
    });

    return user ? this.toBasic(user) : null;
  }

  /**
   * 根据用户名获取用户
   */
  async getByUsername(username: string): Promise<(UserBasic & { password: string }) | null> {
    const user = await prisma.user.findUnique({
      where: { username },
    });

    return user as (UserBasic & { password: string }) | null;
  }

  /**
   * 更新用户
   */
  async update(id: string, data: UpdateUserRequest): Promise<UserBasic> {
    const user = await prisma.user.update({
      where: { id },
      data: {
        email: data.email,
        displayName: data.displayName,
        role: data.role,
        status: data.status,
      },
    });

    return this.toBasic(user);
  }

  /**
   * 修改密码
   */
  async changePassword(id: string, oldPassword: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new Error('用户不存在');
    }

    // 验证旧密码
    const isValid = await bcrypt.compare(oldPassword, user.password);
    if (!isValid) {
      throw new Error('旧密码错误');
    }

    // 验证新密码强度
    if (!validatePassword(newPassword)) {
      throw new Error('密码必须至少8位，且包含数字和字母');
    }

    // 更新密码
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });
  }

  /**
   * 重置密码（管理员操作）
   */
  async resetPassword(id: string, newPassword: string): Promise<void> {
    // 验证密码强度
    if (!validatePassword(newPassword)) {
      throw new Error('密码必须至少8位，且包含数字和字母');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });
  }

  /**
   * 更新用户状态
   */
  async updateStatus(id: string, status: 'active' | 'disabled'): Promise<UserBasic> {
    const user = await prisma.user.update({
      where: { id },
      data: { status },
    });

    return this.toBasic(user);
  }

  /**
   * 更新最后登录时间
   */
  async updateLastLogin(id: string): Promise<void> {
    await prisma.user.update({
      where: { id },
      data: { lastLoginAt: new Date() },
    });
  }

  /**
   * 获取用户权限
   */
  async getPermissions(userId: string): Promise<UserPermission[]> {
    const permissions = await prisma.userPermission.findMany({
      where: { userId },
    });
    return permissions.map(p => ({
      ...p,
      resource: p.resource as ResourceType,
      action: p.action as ActionType,
    }));
  }

  /**
   * 更新用户权限
   */
  async updatePermissions(
    userId: string,
    permissions: Array<{ resource: ResourceType; action: ActionType }>
  ): Promise<void> {
    const uniquePermissions = Array.from(
      new Map(
        permissions.map((p) => [`${p.resource}-${p.action}`, p])
      ).values()
    );

    await prisma.$transaction(async (tx) => {
      await tx.userPermission.deleteMany({
        where: { userId },
      });

      if (uniquePermissions.length > 0) {
        await tx.userPermission.createMany({
          data: uniquePermissions.map((p) => ({
            userId,
            resource: p.resource,
            action: p.action,
          })),
        });
      }
    });
  }

  /**
   * 验证用户登录
   */
  async validateLogin(username: string, password: string): Promise<UserBasic | null> {
    const user = await prisma.user.findUnique({
      where: { username },
    });

    if (!user) {
      return null;
    }

    if (user.status !== 'active') {
      throw new Error('账号已被禁用');
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return null;
    }

    // 更新最后登录时间
    await this.updateLastLogin(user.id);

    return this.toBasic(user);
  }

  /**
   * 删除用户
   */
  async delete(id: string): Promise<void> {
    await prisma.user.delete({
      where: { id },
    });
  }

  /**
   * 转换为基本用户信息
   */
  private toBasic(user: any): UserBasic {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}

export const userService = new UserService();
