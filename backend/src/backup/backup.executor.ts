/**
 * 备份执行器模块
 * 负责执行 pg_dump 命令进行数据库备份
 */

import { spawn } from 'child_process';
import { getBackupConfig, getPgEnv } from './backup.config.js';
import { backupStorage } from './backup.storage.js';
import type { BackupMetadata, BackupStrategy, BackupResult } from './backup.types.js';

/**
 * 备份执行器类
 */
export class BackupExecutor {
  private config = getBackupConfig();

  /**
   * 执行全量备份
   * @param strategy 备份策略
   * @returns 备份结果
   */
  async executeFullBackup(strategy: BackupStrategy = 'manual'): Promise<BackupResult> {
    const startTime = Date.now();

    // 确保备份目录存在
    await backupStorage.ensureBackupDir();

    // 生成备份 ID 和文件名
    const backupId = backupStorage.generateBackupId();
    const fileName = backupStorage.generateFileName(backupId, strategy);
    const filePath = backupStorage.getBackupFilePath(fileName);

    // 创建初始元数据
    const metadata: BackupMetadata = {
      backupId,
      type: 'full',
      strategy,
      database: this.config.database.database,
      timestamp: new Date().toISOString(),
      fileSize: 0,
      fileName,
      filePath,
      status: 'running',
    };

    await backupStorage.saveMetadata(metadata);

    console.log(`[BackupExecutor] 开始备份: ${backupId}`);
    console.log(`[BackupExecutor] 策略: ${strategy}`);
    console.log(`[BackupExecutor] 文件: ${fileName}`);

    try {
      // 执行 pg_dump 命令
      await this.runPgDump(filePath);

      // 计算文件大小和校验和
      const fileSize = backupStorage.getFileSize(filePath);
      const checksum = await backupStorage.calculateChecksum(filePath);

      // 更新元数据
      metadata.fileSize = fileSize;
      metadata.checksum = checksum;
      metadata.status = 'success';
      metadata.duration = Date.now() - startTime;

      await backupStorage.saveMetadata(metadata);

      console.log(`[BackupExecutor] 备份成功: ${backupId}`);
      console.log(`[BackupExecutor] 文件大小: ${fileSize} 字节`);
      console.log(`[BackupExecutor] 耗时: ${metadata.duration}ms`);

      return {
        success: true,
        metadata,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      // 更新元数据为失败状态
      metadata.status = 'failed';
      metadata.error = errorMessage;
      metadata.duration = Date.now() - startTime;

      await backupStorage.saveMetadata(metadata);

      console.error(`[BackupExecutor] 备份失败: ${backupId}`);
      console.error(`[BackupExecutor] 错误: ${errorMessage}`);

      return {
        success: false,
        metadata,
        error: errorMessage,
      };
    }
  }

  /**
   * 执行 pg_dump 命令
   * @param outputPath 输出文件路径
   */
  private async runPgDump(outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const env = getPgEnv();

      // pg_dump 命令参数
      // -F c: 使用自定义格式（压缩）
      // -f: 输出文件
      // -Z: 压缩级别
      // --no-owner: 不输出设置所有权命令
      // --no-privileges: 不输出访问权限命令
      const args = [
        '-F', 'c',
        '-f', outputPath,
        '-Z', String(this.config.compression.level),
        '--no-owner',
        '--no-privileges',
      ];

      console.log(`[BackupExecutor] 执行命令: pg_dump ${args.join(' ')}`);

      const pgDump = spawn('pg_dump', args, {
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';

      pgDump.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      pgDump.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      pgDump.on('close', (code) => {
        if (code === 0) {
          console.log(`[BackupExecutor] pg_dump 执行成功`);
          resolve();
        } else {
          console.error(`[BackupExecutor] pg_dump 执行失败，退出码: ${code}`);
          console.error(`[BackupExecutor] stderr: ${stderr}`);
          reject(new Error(`pg_dump failed with code ${code}: ${stderr}`));
        }
      });

      pgDump.on('error', (err) => {
        console.error(`[BackupExecutor] pg_dump 执行错误: ${err.message}`);
        reject(err);
      });
    });
  }

  /**
   * 获取数据库表列表
   * @returns 表名列表
   */
  async getTableList(): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const env = getPgEnv();

      // 使用 psql 查询表列表
      const args = [
        '-c',
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;",
        '-t',
        '-A',
      ];

      const psql = spawn('psql', args, {
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';

      psql.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      psql.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      psql.on('close', (code) => {
        if (code === 0) {
          const tables = stdout.trim().split('\n').filter(t => t.length > 0);
          resolve(tables);
        } else {
          reject(new Error(`psql failed with code ${code}: ${stderr}`));
        }
      });

      psql.on('error', reject);
    });
  }
}

/**
 * 备份执行器实例
 */
export const backupExecutor = new BackupExecutor();
