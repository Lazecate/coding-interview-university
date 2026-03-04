/**
 * 备份模块配置管理
 * 从环境变量读取配置信息
 */

import type { BackupConfig } from './backup.types.js';
import path from 'path';

/**
 * 获取备份配置
 * @returns 备份配置对象
 */
export function getBackupConfig(): BackupConfig {
  return {
    enabled: process.env.BACKUP_ENABLED !== 'false',
    backupDir: process.env.BACKUP_DIR || path.join(process.cwd(), 'backups'),
    database: {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_NAME || 'utenon',
    },
    compression: {
      enabled: true,
      level: 6,
    },
  };
}

/**
 * 数据库连接字符串（用于 pg_dump）
 * @returns PostgreSQL 连接字符串
 */
export function getDatabaseUrl(): string {
  const config = getBackupConfig();
  const { host, port, user, password, database } = config.database;
  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
}

/**
 * PG 连接环境变量（用于 pg_dump 命令）
 * @returns 环境变量对象
 */
export function getPgEnv(): Record<string, string> {
  const config = getBackupConfig();
  return {
    PGHOST: config.database.host,
    PGPORT: String(config.database.port),
    PGUSER: config.database.user,
    PGPASSWORD: config.database.password,
    PGDATABASE: config.database.database,
  };
}
