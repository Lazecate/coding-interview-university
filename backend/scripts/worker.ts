/**
 * Worker 启动脚本
 * 独立进程运行任务处理器
 */

import 'dotenv/config';
import { startWorker, stopWorker, getWorkerStatus } from '../src/worker/index.js';
import { checkQueueStatus, closeQueue } from '../src/queue/index.js';
import { checkRedisConnection, closeRedis } from '../src/config/redis.js';

const CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY || '1', 10);

async function main(): Promise<void> {
  console.log('[Worker Script] Starting worker process...');
  console.log(`[Worker Script] Concurrency: ${CONCURRENCY}`);

  const redisHealthy = await checkRedisConnection();
  if (!redisHealthy) {
    console.error('[Worker Script] Redis connection failed, exiting...');
    process.exit(1);
  }
  console.log('[Worker Script] Redis connection OK');

  const queueStatus = await checkQueueStatus();
  console.log('[Worker Script] Queue status:', queueStatus);

  startWorker(CONCURRENCY);

  const status = getWorkerStatus();
  console.log('[Worker Script] Worker status:', status);

  console.log('[Worker Script] Worker started, waiting for tasks...');
}

async function shutdown(signal: string): Promise<void> {
  console.log(`[Worker Script] Received ${signal}, shutting down...`);

  await stopWorker();
  await closeQueue();
  await closeRedis();

  console.log('[Worker Script] Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (error: Error) => {
  console.error('[Worker Script] Uncaught exception:', error);
  shutdown('uncaughtException').catch(() => process.exit(1));
});

process.on('unhandledRejection', (reason: unknown) => {
  console.error('[Worker Script] Unhandled rejection:', reason);
});

main().catch((error: Error) => {
  console.error('[Worker Script] Failed to start:', error);
  process.exit(1);
});
