import { defineConfig } from '@prisma/config';

/**
 * Prisma 配置文件
 * Prisma 7.x 使用此文件配置数据库连接
 */
export default defineConfig({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});
