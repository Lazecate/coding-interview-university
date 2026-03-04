# 数据库备份方案

## 方案概述

基于 PostgreSQL 原生 `pg_dump` 工具，使用 Node.js 编写备份脚本，通过 `node-cron` 实现定时备份。支持全量备份和增量备份，提供灵活的备份策略和保留策略。

## 技术架构

### 技术栈
- **备份工具**: PostgreSQL `pg_dump` / `pg_dumpall`
- **定时任务**: `node-cron`
- **文件操作**: Node.js `fs` / `fs-extra`
- **压缩工具**: `zlib` (gzip)
- **日志记录**: `pino`

### 架构图

```
┌─────────────────────────────────────────────────────────┐
│                    备份管理系统                            │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌────────────┐ │
│  │  备份调度器   │───▶│  备份执行器   │───▶│  备份存储   │ │
│  │ (node-cron)  │    │  (pg_dump)   │    │  (本地文件) │ │
│  └──────────────┘    └──────────────┘    └────────────┘ │
│         │                   │                   │        │
│         │                   │                   │        │
│         ▼                   ▼                   ▼        │
│  ┌──────────────┐    ┌──────────────┐    ┌────────────┐ │
│  │  备份策略     │    │  压缩模块     │    │  清理策略   │ │
│  │  (全量/增量)  │    │  (gzip)      │    │  (保留周期) │ │
│  └──────────────┘    └──────────────┘    └────────────┘ │
│         │                   │                   │        │
│         └───────────────────┴───────────────────┘        │
│                             │                            │
│                             ▼                            │
│                    ┌──────────────┐                     │
│                    │  日志记录     │                     │
│                    │  (pino)      │                     │
│                    └──────────────┘                     │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

## 功能设计

### 1. 备份类型

#### 1.1 全量备份
- 备份整个数据库
- 生成完整 SQL 文件
- 使用 `pg_dump` 的 `custom` 格式（压缩、可恢复）
- 执行频率：每周一次（凌晨低峰期）

#### 1.2 增量备份
- 基于 WAL (Write-Ahead Log) 归档
- 记录自上次备份以来的变更
- 使用 `pg_archivecleanup` 管理 WAL 文件
- 执行频率：每天一次

### 2. 备份策略

| 策略类型 | 执行频率 | 保留周期 | 备份内容 |
|---------|---------|---------|---------|
| 每周全量 | 每周日凌晨 3:00 | 4 周 | 完整数据库 |
| 每月全量 | 每月 1 日凌晨 4:00 | 12 个月 | 完整数据库 |
| 增量备份 | 每天 | 72 小时 | WAL 归档 |

### 3. 核心功能模块

#### 3.1 备份调度器 (BackupScheduler)
- 基于 `node-cron` 实现定时任务
- 支持动态配置备份计划
- 任务状态监控和错误处理

#### 3.2 备份执行器 (BackupExecutor)
- 执行 `pg_dump` 命令
- 生成备份文件
- 压缩备份文件
- 记录备份元数据

#### 3.3 备份存储 (BackupStorage)
- 本地文件系统存储
- 目录结构组织
- 文件命名规范

#### 3.4 清理策略 (CleanupPolicy)
- 自动清理过期备份
- 保留策略配置
- 磁盘空间监控

#### 3.5 日志记录 (BackupLogger)
- 记录备份操作日志
- 备份成功/失败通知
- 日志文件轮转

## 实现细节

### 目录结构

```
backend/
├── src/
│   ├── backup/
│   │   ├── backup.scheduler.ts      # 备份调度器
│   │   ├── backup.executor.ts        # 备份执行器
│   │   ├── backup.storage.ts         # 备份存储管理
│   │   ├── backup.cleanup.ts         # 清理策略
│   │   ├── backup.logger.ts          # 日志记录
│   │   ├── backup.types.ts           # 类型定义
│   │   ├── backup.config.ts          # 配置管理
│   │   └── index.ts                  # 导出模块
│   └── scripts/
│       └── backup-runner.ts          # 备份运行脚本
├── backups/                          # 备份文件目录
│   ├── full/                         # 全量备份
│   │   ├── daily/                    # 每日备份
│   │   ├── weekly/                   # 每周备份
│   │   └── monthly/                  # 每月备份
│   └── incremental/                 # 增量备份
│       └── wal/                      # WAL 归档
└── logs/
    └── backup.log                    # 备份日志
```

### 备份文件命名规范

```
# 全量备份
{database}_{type}_{timestamp}.sql.gz
# 示例: utenon_full_daily_20260304_020000.sql.gz

# 增量备份
{database}_incremental_{timestamp}.wal
# 示例: utenon_incremental_20260304_080000.wal
```

### 备份元数据

每次备份生成元数据文件 `metadata.json`：

```json
{
  "backupId": "bkp_20260304_020000",
  "type": "full",
  "strategy": "daily",
  "database": "utenon",
  "timestamp": "2026-03-04T02:00:00Z",
  "fileSize": 12345678,
  "fileName": "utenon_full_daily_20260304_020000.sql.gz",
  "checksum": "sha256:abc123...",
  "status": "success",
  "duration": 45,
  "tables": ["agents", "conversations", "skills", ...]
}
```

### 配置参数

```typescript
interface BackupConfig {
  // 数据库配置
  database: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  };

  // 备份目录
  backupDir: string;
  logDir: string;

  // 备份策略
  strategies: {
    daily: {
      enabled: boolean;
      cron: string;              // "0 2 * * *"
      retention: number;         // 7 days
    };
    weekly: {
      enabled: boolean;
      cron: string;              // "0 3 * * 0"
      retention: number;         // 4 weeks
    };
    monthly: {
      enabled: boolean;
      cron: string;              // "0 4 1 * *"
      retention: number;         // 12 months
    };
    incremental: {
      enabled: boolean;
      cron: string;              // "0 * * * *"
      retention: number;         // 24 hours
    };
  };

  // 压缩配置
  compression: {
    enabled: boolean;
    level: number;               // 1-9
  };

  // 通知配置
  notifications: {
    enabled: boolean;
    onSuccess: boolean;
    onFailure: boolean;
  };
}
```

## API 接口设计

### 1. 手动触发备份

```typescript
POST /api/backup/manual
Request Body:
{
  "type": "full" | "incremental",
  "strategy": "daily" | "weekly" | "monthly"
}

Response:
{
  "backupId": "bkp_20260304_120000",
  "status": "started",
  "estimatedDuration": 45
}
```

### 2. 查询备份列表

```typescript
GET /api/backup/list?type=full&limit=20&offset=0

Response:
{
  "total": 50,
  "backups": [
    {
      "backupId": "bkp_20260304_020000",
      "type": "full",
      "strategy": "daily",
      "timestamp": "2026-03-04T02:00:00Z",
      "fileSize": 12345678,
      "status": "success",
      "fileName": "utenon_full_daily_20260304_020000.sql.gz"
    }
  ]
}
```

### 3. 下载备份文件

```typescript
GET /api/backup/download/:backupId

Response: Binary file download
```

### 4. 删除备份

```typescript
DELETE /api/backup/:backupId

Response:
{
  "success": true,
  "message": "Backup deleted successfully"
}
```

### 5. 查询备份状态

```typescript
GET /api/backup/status/:backupId

Response:
{
  "backupId": "bkp_20260304_020000",
  "status": "success",
  "progress": 100,
  "duration": 45,
  "fileSize": 12345678
}
```

### 6. 恢复备份

```typescript
POST /api/backup/restore
Request Body:
{
  "backupId": "bkp_20260304_020000",
  "confirm": true
}

Response:
{
  "restoreId": "rst_20260304_130000",
  "status": "started",
  "estimatedDuration": 60
}
```

## 使用指南

### 1. 安装依赖

```bash
cd backend
pnpm add node-cron fs-extra pino
pnpm add -D @types/node-cron
```

### 2. 配置备份

在 `.env` 文件中添加：

```env
# 备份配置
BACKUP_ENABLED=true
BACKUP_DIR=./backups
BACKUP_LOG_DIR=./logs

# 数据库配置
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=utenon

# 备份策略
DAILY_BACKUP_ENABLED=true
DAILY_BACKUP_CRON="0 2 * * *"
DAILY_BACKUP_RETENTION=7

WEEKLY_BACKUP_ENABLED=true
WEEKLY_BACKUP_CRON="0 3 * * 0"
WEEKLY_BACKUP_RETENTION=4

MONTHLY_BACKUP_ENABLED=true
MONTHLY_BACKUP_CRON="0 4 1 * *"
MONTHLY_BACKUP_RETENTION=12

INCREMENTAL_BACKUP_ENABLED=true
INCREMENTAL_BACKUP_CRON="0 * * * *"
INCREMENTAL_BACKUP_RETENTION=24
```

### 3. 启动备份服务

```bash
# 方式一：作为独立服务运行
pnpm run backup:start

# 方式二：集成到主应用
# 在 src/index.ts 中导入备份模块
import { BackupScheduler } from './backup';
const scheduler = new BackupScheduler();
scheduler.start();
```

### 4. 手动执行备份

```bash
pnpm run backup:manual --type=full --strategy=daily
```

### 5. 查看备份日志

```bash
tail -f logs/backup.log
```

## 恢复流程

### 1. 全量恢复

```bash
# 解压备份文件
gunzip backups/full/daily/utenon_full_daily_20260304_020000.sql.gz

# 恢复数据库
psql -h localhost -U postgres -d utenon -f backups/full/daily/utenon_full_daily_20260304_020000.sql
```

### 2. 增量恢复

```bash
# 1. 先恢复最近的全量备份
pg_restore -h localhost -U postgres -d utenon -Fc backups/full/daily/utenon_full_daily_20260304_020000.dump

# 2. 应用增量 WAL 文件
# 配置 PostgreSQL recovery.conf
restore_command = 'cp /path/to/wal/%f %p'
```

## 注意事项

### 安全性
1. 备份文件包含敏感数据，必须设置适当的文件权限
2. 备份目录不应暴露在 Web 可访问路径
3. 定期验证备份文件的完整性
4. 考虑对备份文件进行加密

### 性能优化
1. 在低峰期执行全量备份
2. 使用 `pg_dump` 的 `-j` 参数启用并行备份
3. 压缩备份文件以节省存储空间
4. 监控磁盘空间，避免备份导致磁盘满

### 监控告警
1. 备份失败时发送告警通知
2. 监控备份执行时间，异常时告警
3. 监控磁盘空间使用率
4. 定期测试恢复流程

### 测试验证
1. 定期进行恢复测试
2. 验证备份数据的完整性
3. 确保备份文件可正常恢复
4. 记录恢复流程和问题处理

## 扩展性

### 未来可扩展功能
1. 支持云存储（AWS S3、阿里云 OSS）
2. 支持备份加密
3. 支持跨地域备份
4. 支持备份文件校验和验证
5. 支持备份性能监控和报告
6. 支持自动故障转移

## 参考资料

- [PostgreSQL 官方文档 - pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)
- [PostgreSQL 官方文档 - PITR](https://www.postgresql.org/docs/current/continuous-archiving.html)
- [node-cron 文档](https://www.npmjs.com/package/node-cron)
- [Prisma 备份最佳实践](https://www.prisma.io/docs/guides/database/backup-restore)
