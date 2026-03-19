/**
 * Agent 类型定义
 */

export type AgentType = 'chat' | 'tool' | 'skill';
export type AgentStatus = 'created' | 'active' | 'suspended' | 'terminated';
export type UIAdapterType = 'chatbox' | 'input_only' | 'api' | 'autonomous';

/**
 * 飞书 Mention 配置
 * 用于关键词触发时自动 @ 指定用户或通知指定机器人
 */
export interface FeishuMentionConfig {
  /** 是否启用 Mention 功能 */
  enabled: boolean;
  /** 触发关键词列表，如 ["@@跟进", "@@提醒"] */
  keywords: string[];
  /** 需要 @ 的用户 Open ID 列表（人类用户，格式：ou_xxx） */
  userOpenIds?: string[];
  /** 需要通知的机器人 App ID 列表（机器人，格式：cli_xxx），将直接调用 API 发送消息 */
  notifyBotIds?: string[];
}

export interface AgentModelConfig {
  provider: string;
  modelId: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AgentCapabilities {
  type: AgentType;
  allowedSkills?: string[];
  allowedTools?: string[];
  allowedKnowledgeBases?: string[];
}

export interface AgentMemoryConfig {
  type: 'short_term' | 'long_term' | 'none';
  maxHistory?: number;
  longTerm?: {
    enabled: boolean;
    topK?: number;
    threshold?: number;
  };
}

export interface AgentUIConfig {
  adapter: UIAdapterType;
  theme?: 'light' | 'dark' | 'auto';
  showStatus?: boolean;
  allowRetry?: boolean;
  allowRegenerate?: boolean;
  inputPlaceholder?: string;
  welcomeMessage?: string;
}

export interface AgentEditable {
  model: boolean;
  systemPrompt: boolean;
  capabilities: boolean;
  ui: boolean;
}

export interface AgentConfig {
  model: AgentModelConfig;
  capabilities: AgentCapabilities;
  memory: AgentMemoryConfig;
  systemPrompt?: string;
  ui?: AgentUIConfig;
}

export interface Agent {
  id: string;
  name: string;
  description?: string;
  type: AgentType;
  subType?: 'tool_creator';
  config: AgentConfig;
  status: AgentStatus;
  isSystem?: boolean;
  editable?: AgentEditable;
  createdAt: Date;
  updatedAt: Date;
  // 飞书配置
  feishuAppId?: string;
  feishuAppSecret?: string;
  feishuBotEnabled?: boolean;
  feishuWorkspace?: string;
  feishuMention?: FeishuMentionConfig;
}

export interface CreateAgentInput {
  name: string;
  type: AgentType;
  description?: string;
  config: AgentConfig;
  status?: AgentStatus;
  feishuAppId?: string;
  feishuAppSecret?: string;
  feishuBotEnabled?: boolean;
  feishuWorkspace?: string;
  feishuMention?: FeishuMentionConfig;
}

export interface UpdateAgentInput {
  name?: string;
  type?: AgentType;
  description?: string;
  config?: Partial<AgentConfig>;
  status?: AgentStatus;
  feishuAppId?: string;
  feishuAppSecret?: string;
  feishuBotEnabled?: boolean;
  feishuWorkspace?: string;
  feishuMention?: FeishuMentionConfig;
}
