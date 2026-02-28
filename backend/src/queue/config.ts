/**
 * 队列配置
 * BullMQ 队列的全局配置
 */

import { QueueOptions, WorkerOptions } from 'bullmq';

/**
 * 获取 Redis 连接配置
 */
function getRedisConnection() {
  return {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  };
}

export const redisConnection = getRedisConnection();

export const defaultQueueOptions: QueueOptions = {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: {
      count: 100,
      age: 24 * 3600,
    },
    removeOnFail: {
      count: 50,
      age: 7 * 24 * 3600,
    },
  },
};

export const createWorkerOptions = (concurrency: number = 1): WorkerOptions => ({
  connection: redisConnection,
  concurrency,
  limiter: {
    max: 10,
    duration: 1000,
  },
});

export const QUEUE_CONFIG = {
  TASK_QUEUE: {
    name: 'tasks',
    concurrency: 1,
  },
  DEAD_LETTER_QUEUE: {
    name: 'tasks:dead-letter',
    concurrency: 1,
  },
} as const;

export const TASK_PROCESSING_CONFIG = {
  maxRetryAttempts: 3,
  retryDelay: 1000,
  taskTimeout: 10 * 60 * 1000,
  cleanupInterval: 60 * 60 * 1000,
} as const;
