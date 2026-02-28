import { Redis } from 'ioredis';

/**
 * Redis 连接配置
 * 用于 BullMQ 任务队列和缓存
 */

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

/**
 * 获取 Redis URL
 */
function getRedisUrl(): string {
  return process.env.REDIS_URL || 'redis://localhost:6379';
}

/**
 * Redis Client 实例
 * 单例模式，避免重复创建连接
 */
export const redis = globalForRedis.redis ?? new Redis(getRedisUrl(), {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  retryStrategy: (times: number) => {
    if (times > 3) {
      console.error('[Redis] Connection failed after 3 retries');
      return null;
    }
    const delay = Math.min(times * 200, 2000);
    console.log(`[Redis] Retrying connection in ${delay}ms (attempt ${times})`);
    return delay;
  },
});

redis.on('connect', () => {
  console.log('[Redis] Connected successfully');
});

redis.on('error', (error: Error) => {
  console.error('[Redis] Connection error:', error);
});

redis.on('close', () => {
  console.log('[Redis] Connection closed');
});

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redis = redis;
}

/**
 * 关闭 Redis 连接
 */
export async function closeRedis(): Promise<void> {
  await redis.quit();
  console.log('[Redis] Connection closed gracefully');
}

/**
 * 检查 Redis 连接状态
 */
export async function checkRedisConnection(): Promise<boolean> {
  try {
    const result = await redis.ping();
    return result === 'PONG';
  } catch (error) {
    console.error('[Redis] Health check failed:', error);
    return false;
  }
}
