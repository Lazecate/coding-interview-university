/**
 * 数据库备份模块类型定义
 */

/**
 * 备份类型
 */
export type BackupType = 'full';

/**
 * 备份策略
 */
export type BackupStrategy = 'manual' | 'daily' | 'weekly' | 'monthly';

/**
 * 备份状态
 */
export type BackupStatus = 'pending' | 'running' | 'success' | 'failed';

/**
 * 备份元数据
 */
export interface BackupMetadata {
  /** 备份 ID */
  backupId: string;
  /** 备份类型 */
  type: BackupType;
  /** 备份策略 */
  strategy: BackupStrategy;
  /** 数据库名称 */
  database: string;
  /** 备份时间戳 */
  timestamp: string;
  /** 文件大小（字节） */
  fileSize: number;
  /** 文件名 */
  fileName: string;
  /** 文件路径 */
  filePath: string;
  /** 文件校验和 */
  checksum?: string;
  /** 备份状态 */
  status: BackupStatus;
  /** 执行时长（毫秒） */
  duration?: number;
  /** 错误信息 */
  error?: string;
  /** 备份的表列表 */
  tables?: string[];
}

/**
 * 备份配置
 */
export interface BackupConfig {
  /** 是否启用备份 */
  enabled: boolean;
  /** 备份目录 */
  backupDir: string;
  /** 数据库配置 */
  database: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  };
  /** 压缩配置 */
  compression: {
    enabled: boolean;
    level: number;
  };
}

/**
 * 手动备份请求
 */
export interface ManualBackupRequest {
  /** 备份策略（默认 manual） */
  strategy?: BackupStrategy;
}

/**
 * 备份列表查询参数
 */
export interface BackupListQuery {
  /** 备份类型 */
  type?: BackupType;
  /** 备份策略 */
  strategy?: BackupStrategy;
  /** 备份状态 */
  status?: BackupStatus;
  /** 分页限制 */
  limit?: number;
  /** 分页偏移 */
  offset?: number;
}

/**
 * 备份列表响应
 */
export interface BackupListResponse {
  /** 总数 */
  total: number;
  /** 备份列表 */
  backups: BackupMetadata[];
}

/**
 * 备份执行结果
 */
export interface BackupResult {
  /** 是否成功 */
  success: boolean;
  /** 备份元数据 */
  metadata?: BackupMetadata;
  /** 错误信息 */
  error?: string;
}
