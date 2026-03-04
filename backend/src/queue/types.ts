/**
 * 任务队列类型定义
 * 用于 BullMQ 任务队列的任务类型和接口定义
 */

export type TaskType = 'chat' | 'skill' | 'tool' | 'feishu_message' | 'notify_bot';

export type TaskStatus = 'pending' | 'waiting' | 'active' | 'completed' | 'failed' | 'delayed';

export interface TaskPriority {
  LOW: number;
  NORMAL: number;
  HIGH: number;
  URGENT: number;
}

export const TASK_PRIORITY: TaskPriority = {
  LOW: 10,
  NORMAL: 5,
  HIGH: 1,
  URGENT: 0,
};

export interface ChatTaskData {
  taskType: 'chat';
  agentId: string;
  sessionId?: string;
  chatId?: string;
  userId?: string;
  message: string;
  files?: Array<{
    fileKey: string;
    fileName: string;
    fileSize?: number;
    mimeType?: string;
  }>;
  context?: Record<string, unknown>;
}

export interface SkillTaskData {
  taskType: 'skill';
  agentId: string;
  sessionId?: string;
  skillId: string;
  input: Record<string, unknown>;
  context?: Record<string, unknown>;
}

export interface ToolTaskData {
  taskType: 'tool';
  agentId: string;
  sessionId?: string;
  toolId: string;
  input: Record<string, unknown>;
  context?: Record<string, unknown>;
}

/**
 * 飞书消息任务数据
 */
export interface FeishuMessageTaskData {
  taskType: 'feishu_message';
  agentId: string;
  message: string;
  chatId: string;
  receiveId: string;
  receiveIdType: 'open_id' | 'chat_id';
  senderOpenId?: string;
  userName: string;
  feishuConfig: {
    appId: string;
    appSecret: string;
    verificationToken?: string;
    encryptKey?: string;
    domain?: string;
    folderToken?: string;
    mention?: {
      enabled: boolean;
      keywords: string[];
      userOpenIds?: string[];
      notifyBotIds?: string[];
    };
  };
  sessionId?: string;
}

/**
 * 通知机器人任务数据
 * 当 Agent A 完成任务后，通知 Agent B（机器人）继续处理
 */
export interface NotifyBotTaskData {
  taskType: 'notify_bot';
  /** 目标 Agent ID（机器人对应的 Agent） */
  targetAgentId: string;
  /** 源 Agent ID（触发通知的 Agent） */
  sourceAgentId: string;
  /** 消息内容（源 Agent 的 fullResponse） */
  message: string;
  /** 群聊 ID */
  chatId: string;
  /** 接收者 ID */
  receiveId: string;
  receiveIdType: 'open_id' | 'chat_id';
  /** 源 Agent 的飞书配置 */
  feishuConfig: {
    appId: string;
    appSecret: string;
    domain?: string;
    folderToken?: string;
  };
  /** 目标 Agent 的 mention 配置 */
  targetAgentMention?: {
    enabled: boolean;
    keywords: string[];
    userOpenIds?: string[];
  };
  /** 源会话 ID（可选） */
  sessionId?: string;
}

export type TaskData = ChatTaskData | SkillTaskData | ToolTaskData | FeishuMessageTaskData | NotifyBotTaskData;

export interface TaskResult {
  success: boolean;
  output?: unknown;
  error?: string;
  duration?: number;
  metadata?: Record<string, unknown>;
}

export interface TaskJobOptions {
  priority?: number;
  delay?: number;
  attempts?: number;
  backoff?: {
    type: 'fixed' | 'exponential';
    delay: number;
  };
  removeOnComplete?: boolean | number;
  removeOnFail?: boolean | number;
  jobId?: string;
}

export const DEFAULT_JOB_OPTIONS: TaskJobOptions = {
  priority: TASK_PRIORITY.NORMAL,
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 1000,
  },
  removeOnComplete: 100,
  removeOnFail: 50,
};

export const QUEUE_NAMES = {
  TASK_QUEUE: 'tasks',
  DEAD_LETTER_QUEUE: 'tasks:dead-letter',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];
