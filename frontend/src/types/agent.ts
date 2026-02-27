/**
 * Agent 类型定义
 */

export type AgentType = 'chat' | 'tool' | 'skill';
export type AgentStatus = 'created' | 'active' | 'suspended' | 'terminated';
export type UIAdapterType = 'chatbox' | 'input_only' | 'api' | 'autonomous';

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
}

export interface AgentMemoryConfig {
  type: 'short_term' | 'long_term' | 'none';
  maxHistory?: number;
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
}

export interface CreateAgentInput {
  name: string;
  type: AgentType;
  description?: string;
  config: AgentConfig;
  feishuAppId?: string;
  feishuAppSecret?: string;
  feishuBotEnabled?: boolean;
  feishuWorkspace?: string;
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
}
