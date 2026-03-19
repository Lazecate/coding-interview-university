import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import staticPlugin from '@fastify/static';
import { agentRoutes } from './api/routes/agent.js';
import { sessionRoutes } from './api/routes/session.js';
import { toolRoutes } from './api/routes/tool.js';
import { skillRoutes } from './api/routes/skill.js';
import { llmProviderRoutes } from './api/routes/llm-provider.js';
import { conversationRoutes } from './api/routes/conversation.js';
import { fileRoutes } from './api/routes/file.js';
import { toolCreatorRoutes } from './api/routes/tool-creator.js';
import { feishuRoutes } from './api/routes/feishu.js';
import { backupRoutes } from './api/routes/backup.js';
import { globalMemoryRoutes } from './api/routes/global-memory.js';
import { knowledgeRoutes } from './api/routes/knowledge.js';
import { authRoutes } from './api/routes/auth.js';
import { userRoutes } from './api/routes/user.js';
import { registerBuiltinTools } from './executors/builtin/index.js';
import { toolRegistry } from './executors/tool.registry.js';
import path from 'path';
import { existsSync, mkdirSync } from 'fs';

/**
 * 创建 Fastify 应用实例
 */
export async function createApp() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
  });

  await app.register(cors, {
    origin: process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(',')
      : true,
  });

  // Security headers
  await app.register(helmet, {
    contentSecurityPolicy: false, // Let frontend handle CSP
  });

  // Rate limiting
  await app.register(rateLimit, {
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    timeWindow: process.env.RATE_LIMIT_WINDOW || '1 minute',
  });

  // 确保上传目录存在
  const uploadDir = path.join(process.cwd(), 'uploads');
  if (!existsSync(uploadDir)) {
    mkdirSync(uploadDir, { recursive: true });
  }
  const imagesDir = path.join(uploadDir, 'images');
  if (!existsSync(imagesDir)) {
    mkdirSync(imagesDir, { recursive: true });
  }

  // 注册静态文件服务
  await app.register(staticPlugin, {
    root: uploadDir,
    prefix: '/uploads/',
  });

  app.get('/health', async () => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '0.1.0',
    };
  });

  await app.register(agentRoutes);
  await app.register(sessionRoutes);
  await app.register(toolRoutes);
  await app.register(skillRoutes);
  await app.register(llmProviderRoutes);
  await app.register(conversationRoutes);
  await app.register(fileRoutes);
  await app.register(toolCreatorRoutes);
  await app.register(feishuRoutes);
  await app.register(backupRoutes);
  await app.register(globalMemoryRoutes);
  await app.register(knowledgeRoutes);
  await app.register(authRoutes);
  await app.register(userRoutes);

  registerBuiltinTools();
  await toolRegistry.loadAllActive();

  return app;
}
