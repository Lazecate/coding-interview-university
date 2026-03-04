/// <reference types="node" />

import { defineConfig } from '@prisma/config';

/**
 * Prisma 配置文件
 * Prisma 7.x 使用此文件配置数据库连接
 * 使用环境变量 DATABASE_URL，避免硬编码敏感信息
 */
export default defineConfig({
  datasource: {
    url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/utenon',
  },
});
