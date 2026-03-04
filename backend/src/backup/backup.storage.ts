/**
 * 备份存储管理模块
 * 负责备份文件的存储、读取和管理
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getBackupConfig } from './backup.config.js';
import type { BackupMetadata, BackupStrategy, BackupListQuery } from './backup.types.js';

/**
 * 备份存储管理类
 */
export class BackupStorage {
  private config = getBackupConfig();

  /**
   * 确保备份目录存在
   */
  async ensureBackupDir(): Promise<void> {
    const backupDir = this.config.backupDir;
    const fullDir = path.join(backupDir, 'full');
    const metadataDir = path.join(backupDir, 'metadata');

    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    if (!fs.existsSync(fullDir)) {
      fs.mkdirSync(fullDir, { recursive: true });
    }
    if (!fs.existsSync(metadataDir)) {
      fs.mkdirSync(metadataDir, { recursive: true });
    }
  }

  /**
   * 生成备份 ID
   * @returns 备份 ID，格式：bkp_YYYYMMDD_HHMMSS
   */
  generateBackupId(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `bkp_${year}${month}${day}_${hours}${minutes}${seconds}`;
  }

  /**
   * 生成备份文件名
   * @param backupId 备份 ID
   * @param strategy 备份策略
   * @returns 文件名
   */
  generateFileName(backupId: string, strategy: BackupStrategy): string {
    const config = getBackupConfig();
    const dbName = config.database.database;
    return `${dbName}_full_${strategy}_${backupId.replace('bkp_', '')}.sql.gz`;
  }

  /**
   * 获取备份文件路径
   * @param fileName 文件名
   * @returns 完整文件路径
   */
  getBackupFilePath(fileName: string): string {
    return path.join(this.config.backupDir, 'full', fileName);
  }

  /**
   * 获取元数据文件路径
   * @param backupId 备份 ID
   * @returns 元数据文件路径
   */
  getMetadataFilePath(backupId: string): string {
    return path.join(this.config.backupDir, 'metadata', `${backupId}.json`);
  }

  /**
   * 保存备份元数据
   * @param metadata 备份元数据
   */
  async saveMetadata(metadata: BackupMetadata): Promise<void> {
    await this.ensureBackupDir();
    const metadataPath = this.getMetadataFilePath(metadata.backupId);
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8');
  }

  /**
   * 读取备份元数据
   * @param backupId 备份 ID
   * @returns 备份元数据，不存在则返回 null
   */
  async getMetadata(backupId: string): Promise<BackupMetadata | null> {
    const metadataPath = this.getMetadataFilePath(backupId);
    if (!fs.existsSync(metadataPath)) {
      return null;
    }
    const content = fs.readFileSync(metadataPath, 'utf-8');
    return JSON.parse(content) as BackupMetadata;
  }

  /**
   * 获取所有备份元数据列表
   * @param query 查询参数
   * @returns 备份元数据列表
   */
  async listMetadata(query?: BackupListQuery): Promise<{ total: number; backups: BackupMetadata[] }> {
    await this.ensureBackupDir();
    const metadataDir = path.join(this.config.backupDir, 'metadata');

    if (!fs.existsSync(metadataDir)) {
      return { total: 0, backups: [] };
    }

    const files = fs.readdirSync(metadataDir).filter(f => f.endsWith('.json'));
    let backups: BackupMetadata[] = [];

    for (const file of files) {
      const content = fs.readFileSync(path.join(metadataDir, file), 'utf-8');
      const metadata = JSON.parse(content) as BackupMetadata;
      backups.push(metadata);
    }

    // 按时间戳降序排序
    backups.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    // 应用过滤条件
    if (query?.type) {
      backups = backups.filter(b => b.type === query.type);
    }
    if (query?.strategy) {
      backups = backups.filter(b => b.strategy === query.strategy);
    }
    if (query?.status) {
      backups = backups.filter(b => b.status === query.status);
    }

    const total = backups.length;

    // 应用分页
    const offset = query?.offset || 0;
    const limit = query?.limit || 20;
    backups = backups.slice(offset, offset + limit);

    return { total, backups };
  }

  /**
   * 删除备份
   * @param backupId 备份 ID
   * @returns 是否删除成功
   */
  async deleteBackup(backupId: string): Promise<boolean> {
    const metadata = await this.getMetadata(backupId);
    if (!metadata) {
      return false;
    }

    // 删除备份文件
    const backupPath = this.getBackupFilePath(metadata.fileName);
    if (fs.existsSync(backupPath)) {
      fs.unlinkSync(backupPath);
    }

    // 删除元数据文件
    const metadataPath = this.getMetadataFilePath(backupId);
    if (fs.existsSync(metadataPath)) {
      fs.unlinkSync(metadataPath);
    }

    return true;
  }

  /**
   * 计算文件校验和
   * @param filePath 文件路径
   * @returns SHA256 校验和
   */
  async calculateChecksum(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', data => hash.update(data));
      stream.on('end', () => resolve(`sha256:${hash.digest('hex')}`));
      stream.on('error', reject);
    });
  }

  /**
   * 获取文件大小
   * @param filePath 文件路径
   * @returns 文件大小（字节）
   */
  getFileSize(filePath: string): number {
    const stats = fs.statSync(filePath);
    return stats.size;
  }

  /**
   * 检查备份文件是否存在
   * @param fileName 文件名
   * @returns 是否存在
   */
  backupExists(fileName: string): boolean {
    const filePath = this.getBackupFilePath(fileName);
    return fs.existsSync(filePath);
  }
}

/**
 * 备份存储管理实例
 */
export const backupStorage = new BackupStorage();
