/**
 * 任务队列服务
 * 提供任务提交、查询、取消等操作
 */

import { Job, QueueEvents } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { taskQueue } from './index.js';
import {
  TaskData,
  TaskResult,
  TaskJobOptions,
  DEFAULT_JOB_OPTIONS,
  TASK_PRIORITY,
  ChatTaskData,
  FeishuMessageTaskData,
  NotifyBotTaskData,
} from './types.js';

const globalForQueueEvents = globalThis as unknown as {
  taskQueueEvents: QueueEvents | undefined;
};

const taskQueueEvents = globalForQueueEvents.taskQueueEvents ?? new QueueEvents('tasks', {
  connection: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
});

if (process.env.NODE_ENV !== 'production') {
  globalForQueueEvents.taskQueueEvents = taskQueueEvents;
}

/**
 * 添加任务到队列
 */
export async function addTask<T extends TaskData>(
  data: T,
  options: TaskJobOptions = {}
): Promise<{ jobId: string; dbTaskId: string }> {
  const jobId = options.jobId || uuidv4();

  // 获取 agentId：对于 notify_bot 类型，使用 targetAgentId
  const agentId = data.taskType === 'notify_bot' 
    ? (data as NotifyBotTaskData).targetAgentId 
    : (data as any).agentId;

  const taskCreateInput: Prisma.TaskCreateInput = {
    taskId: jobId,
    taskType: data.taskType,
    agent: { connect: { id: agentId } },
    message: 'message' in data ? data.message : '',
    priority: options.priority ?? TASK_PRIORITY.NORMAL,
    status: 'pending',
  };

  if (data.sessionId) {
    taskCreateInput.session = { connect: { id: data.sessionId } };
  }
  if ('chatId' in data && data.chatId) {
    taskCreateInput.chatId = data.chatId;
  }
  if ('userId' in data && data.userId) {
    taskCreateInput.userId = data.userId;
  }
  if ('files' in data && data.files) {
    taskCreateInput.files = data.files as Prisma.InputJsonValue;
  }

  const dbTask = await prisma.task.create({
    data: taskCreateInput,
  });

  const jobOptions: TaskJobOptions = {
    ...DEFAULT_JOB_OPTIONS,
    ...options,
    jobId,
  };

  await taskQueue.add(data.taskType, data, jobOptions);

  return {
    jobId,
    dbTaskId: dbTask.id,
  };
}

/**
 * 添加聊天任务
 */
export async function addChatTask(
  data: Omit<ChatTaskData, 'taskType'>,
  options: TaskJobOptions = {}
): Promise<{ jobId: string; dbTaskId: string }> {
  return addTask({ ...data, taskType: 'chat' }, options);
}

/**
 * 添加飞书消息任务
 */
export async function addFeishuMessageTask(
  data: Omit<FeishuMessageTaskData, 'taskType'>,
  options: TaskJobOptions = {}
): Promise<{ jobId: string; dbTaskId: string }> {
  return addTask({ ...data, taskType: 'feishu_message' }, options);
}

/**
 * 获取任务状态
 */
export async function getTaskStatus(jobId: string): Promise<{
  job: Job | undefined;
  dbTask: {
    id: string;
    taskId: string;
    status: string;
    error: string | null;
    result: Prisma.JsonValue | null;
    startedAt: Date | null;
    completedAt: Date | null;
  } | null;
}> {
  const job = await taskQueue.getJob(jobId);
  const dbTask = await prisma.task.findUnique({
    where: { taskId: jobId },
    select: {
      id: true,
      taskId: true,
      status: true,
      error: true,
      result: true,
      startedAt: true,
      completedAt: true,
    },
  });

  return { job, dbTask };
}

/**
 * 取消任务
 */
export async function cancelTask(jobId: string): Promise<boolean> {
  const job = await taskQueue.getJob(jobId);
  if (!job) {
    return false;
  }

  if (['waiting', 'delayed'].includes(await job.getState())) {
    await job.remove();

    await prisma.task.update({
      where: { taskId: jobId },
      data: {
        status: 'cancelled',
        completedAt: new Date(),
      },
    });

    return true;
  }

  return false;
}

/**
 * 等待任务完成
 */
export async function waitForTask(jobId: string, timeout: number = 300000): Promise<TaskResult> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Task ${jobId} timed out after ${timeout}ms`));
    }, timeout);

    taskQueueEvents.once('completed', (args: { jobId: string; returnvalue: string }) => {
      if (args.jobId === jobId) {
        clearTimeout(timer);
        resolve({
          success: true,
          output: args.returnvalue,
        });
      }
    });

    taskQueueEvents.once('failed', (args: { jobId: string; failedReason: string }) => {
      if (args.jobId === jobId) {
        clearTimeout(timer);
        resolve({
          success: false,
          error: args.failedReason,
        });
      }
    });
  });
}

/**
 * 更新任务状态
 */
export async function updateTaskStatus(
  jobId: string,
  status: string,
  data: {
    error?: string;
    result?: Prisma.InputJsonValue;
    startedAt?: Date;
    completedAt?: Date;
    duration?: number;
  } = {}
): Promise<void> {
  await prisma.task.update({
    where: { taskId: jobId },
    data: {
      status,
      ...data,
    },
  });
}

/**
 * 获取 Agent 的任务队列状态
 */
export async function getAgentTaskStats(agentId: string): Promise<{
  pending: number;
  active: number;
  completed: number;
  failed: number;
}> {
  const stats = await prisma.task.groupBy({
    by: ['status'],
    where: { agentId },
    _count: true,
  });

  const result = {
    pending: 0,
    active: 0,
    completed: 0,
    failed: 0,
  };

  for (const stat of stats) {
    switch (stat.status) {
      case 'pending':
      case 'waiting':
      case 'delayed':
        result.pending += stat._count;
        break;
      case 'active':
        result.active += stat._count;
        break;
      case 'completed':
        result.completed += stat._count;
        break;
      case 'failed':
        result.failed += stat._count;
        break;
    }
  }

  return result;
}

export { TASK_PRIORITY };
