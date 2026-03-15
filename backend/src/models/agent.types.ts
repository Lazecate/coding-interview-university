/**
 * Agent 类型等级
 * L1: Chat Agent - 仅对话
 * L2: Tool Agent - 对话 + Tool 调用
 * L3: Skill Agent - 对话 + Tool + Skill 编排
 */
export type AgentType = 'chat' | 'tool' | 'skill' | 'system_agent';

/**
 * Agent 状态
 */
export type AgentStatus = 'created' | 'active' | 'suspended' | 'terminated';

/**
 * 系统 Agent 类型
 */
export type SystemAgentType = 'tool_creator';

/**
 * Agent 模型配置
 */
export interface AgentModelConfig {
  provider: string;
  modelId: string;
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
}

/**
 * Agent 能力配置
 */
export interface AgentCapabilities {
  type: AgentType;
  allowedSkills?: string[];
  allowedTools?: string[];
  allowedKnowledgeBases?: string[];
}

/**
 * Agent 记忆配置
 */
export interface AgentMemoryConfig {
  type: 'short_term' | 'long_term' | 'none';
  maxHistory?: number;
  longTerm?: {
    enabled: boolean;
    topK?: number;
    threshold?: number;
  };
}

/**
 * Agent UI 配置
 */
export interface AgentUIConfig {
  adapter: string;
  theme?: string;
  showStatus?: boolean;
  allowRetry?: boolean;
  allowRegenerate?: boolean;
  inputPlaceholder?: string;
  welcomeMessage?: string;
}

/**
 * Agent 完整配置
 */
export interface AgentConfig {
  model: AgentModelConfig;
  capabilities: AgentCapabilities;
  memory: AgentMemoryConfig;
  systemPrompt?: string;
  ui?: AgentUIConfig;
}

/**
 * 创建 Agent 请求
 */
export interface CreateAgentRequest {
  name: string;
  type: AgentType;
  description?: string;
  config: AgentConfig;
  status?: AgentStatus;
  feishuAppId?: string;
  feishuAppSecret?: string;
  feishuBotEnabled?: boolean;
  feishuWorkspace?: string;
  feishuMention?: {
    enabled: boolean;
    keywords: string[];
    userOpenIds?: string[];
    notifyBotIds?: string[];
  };
}

/**
 * 更新 Agent 请求
 */
export interface UpdateAgentRequest {
  name?: string;
  type?: AgentType;
  description?: string;
  config?: Partial<AgentConfig>;
  status?: AgentStatus;
  feishuAppId?: string;
  feishuAppSecret?: string;
  feishuBotEnabled?: boolean;
  feishuWorkspace?: string;
  feishuMention?: {
    enabled: boolean;
    keywords: string[];
    userOpenIds?: string[];
    notifyBotIds?: string[];
  };
}

/**
 * Session 状态
 */
export type SessionStatus = 'active' | 'ended';

/**
 * 创建 Session 请求
 */
export interface CreateSessionRequest {
  agentId: string;
  context?: Record<string, unknown>;
}

/**
 * 消息角色
 */
export type MessageRole = 'user' | 'agent' | 'system';

/**
 * 创建消息请求
 */
export interface CreateMessageRequest {
  sessionId: string;
  role: MessageRole;
  content: string;
  metadata?: Record<string, unknown>;
}

/**
 * 对话请求
 */
export interface ChatRequest {
  sessionId?: string;
  message: string;
  stream?: boolean;
  files?: Array<{ name: string; path: string }>;
}

/**
 * 对话响应
 */
export interface ChatResponse {
  sessionId: string;
  messageId: string;
  content: string;
  reasoningContent?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}
