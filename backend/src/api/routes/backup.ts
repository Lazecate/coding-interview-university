/**
 * 备份管理 API 路由
 */

import type { FastifyInstance } from 'fastify';
import fs from 'fs';
import path from 'path';
import { backupExecutor } from '../../backup/backup.executor.js';
import { backupStorage } from '../../backup/backup.storage.js';
import { getBackupConfig } from '../../backup/backup.config.js';
import type { BackupStrategy, BackupStatus } from '../../backup/backup.types.js';

/**
 * 注册备份管理路由
 */
export async function backupRoutes(app: FastifyInstance) {
  const config = getBackupConfig();

  /**
   * 手动触发备份
   * POST /api/backup/manual
   */
  app.post('/api/backup/manual', async (request, reply) => {
    if (!config.enabled) {
      return reply.status(400).send({
        success: false,
        error: 'Backup is disabled',
      });
    }

    const body = request.body as { strategy?: string } | undefined;
    const validStrategies = ['manual', 'scheduled', 'pre-deploy'];
    const strategy = body?.strategy && validStrategies.includes(body.strategy) ? body.strategy : 'manual';

    app.log.info(`[BackupAPI] Manual backup requested, strategy: ${strategy}`);

    // 执行备份
    const result = await backupExecutor.executeFullBackup(strategy as any);

    if (result.success) {
      return reply.send({
        success: true,
        backupId: result.metadata?.backupId,
        status: result.metadata?.status,
        fileName: result.metadata?.fileName,
        fileSize: result.metadata?.fileSize,
        duration: result.metadata?.duration,
      });
    } else {
      return reply.status(500).send({
        success: false,
        error: result.error,
        backupId: result.metadata?.backupId,
      });
    }
  });

  /**
   * 查询备份列表
   * GET /api/backup/list
   */
  app.get('/api/backup/list', async (request, reply) => {
    const query = request.query as {
      type?: string;
      strategy?: string;
      status?: string;
      limit?: string;
      offset?: string;
    };

    const limit = query.limit ? parseInt(query.limit, 10) : 20;
    const offset = query.offset ? parseInt(query.offset, 10) : 0;

    if (isNaN(limit) || limit < 1 || limit > 100) {
      return reply.code(400).send({ error: 'Invalid limit (1-100)' });
    }
    if (isNaN(offset) || offset < 0) {
      return reply.code(400).send({ error: 'Invalid offset' });
    }

    const result = await backupStorage.listMetadata({
      type: query.type as 'full' | undefined,
      strategy: query.strategy as BackupStrategy | undefined,
      status: query.status as BackupStatus | undefined,
      limit,
      offset,
    });

    return reply.send({
      success: true,
      total: result.total,
      backups: result.backups,
    });
  });

  /**
   * 查询备份详情
   * GET /api/backup/:backupId
   */
  app.get('/api/backup/:backupId', async (request, reply) => {
    const params = request.params as { backupId: string };
    const metadata = await backupStorage.getMetadata(params.backupId);

    if (!metadata) {
      return reply.status(404).send({
        success: false,
        error: 'Backup not found',
      });
    }

    return reply.send({
      success: true,
      backup: metadata,
    });
  });

  /**
   * 下载备份文件
   * GET /api/backup/download/:backupId
   */
  app.get('/api/backup/download/:backupId', async (request, reply) => {
    const params = request.params as { backupId: string };
    const metadata = await backupStorage.getMetadata(params.backupId);

    if (!metadata) {
      return reply.status(404).send({
        success: false,
        error: 'Backup not found',
      });
    }

    const filePath = backupStorage.getBackupFilePath(metadata.fileName);

    if (!fs.existsSync(filePath)) {
      return reply.status(404).send({
        success: false,
        error: 'Backup file not found',
      });
    }

    // 设置响应头
    reply.header('Content-Type', 'application/gzip');
    reply.header('Content-Disposition', `attachment; filename="${metadata.fileName}"`);
    reply.header('Content-Length', metadata.fileSize);

    // 发送文件
    const fileStream = fs.createReadStream(filePath);
    return reply.send(fileStream);
  });

  /**
   * 删除备份
   * DELETE /api/backup/:backupId
   */
  app.delete('/api/backup/:backupId', async (request, reply) => {
    const params = request.params as { backupId: string };
    const deleted = await backupStorage.deleteBackup(params.backupId);

    if (!deleted) {
      return reply.status(404).send({
        success: false,
        error: 'Backup not found',
      });
    }

    return reply.send({
      success: true,
      message: 'Backup deleted successfully',
    });
  });

  /**
   * 查询备份服务状态
   * GET /api/backup/status
   */
  app.get('/api/backup/status', async (request, reply) => {
    // 获取备份目录信息
    const backupDir = config.backupDir;
    const fullDir = path.join(backupDir, 'full');
    const metadataDir = path.join(backupDir, 'metadata');

    let backupCount = 0;
    let totalSize = 0;

    if (fs.existsSync(metadataDir)) {
      const files = fs.readdirSync(metadataDir).filter(f => f.endsWith('.json'));
      backupCount = files.length;

      for (const file of files) {
        try {
          const content = fs.readFileSync(path.join(metadataDir, file), 'utf-8');
          const metadata = JSON.parse(content);
          totalSize += metadata.fileSize || 0;
        } catch {
          // 忽略解析错误
        }
      }
    }

    return reply.send({
      success: true,
      enabled: config.enabled,
      backupDir,
      database: config.database.database,
      backupCount,
      totalSize,
      totalSizeFormatted: formatBytes(totalSize),
    });
  });
}

/**
 * 格式化字节数为可读格式
 * @param bytes 字节数
 * @returns 格式化后的字符串
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';

  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
