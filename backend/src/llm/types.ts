/**
 * LLM 消息类型
 */
export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

/**
 * Tool 调用
 */
export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

/**
 * Tool 定义
 */
export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

/**
 * 聊天请求参数
 */
export interface ChatParams {
  model: string;
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stream?: boolean;
  tools?: ToolDefinition[];
  toolChoice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  /** Provider 特定参数 */
  options?: Record<string, unknown>;
}

/**
 * 聊天响应
 */
export interface ChatResponse {
  id: string;
  model: string;
  content: string;
  /** 思考链内容（支持 thinking 模型） */
  reasoningContent?: string;
  toolCalls?: ToolCall[];
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/**
 * 流式输出块
 */
export interface StreamChunk {
  id: string;
  delta: string;
  /** 思考链增量内容 */
  reasoningDelta?: string;
  toolCallDeltas?: ToolCall[];
  isFinal: boolean;
}

/**
 * 模型信息
 */
export interface ModelInfo {
  id: string;
  name: string;
  type: 'chat' | 'embedding';
  maxTokens?: number;
  /** embedding 模型维度 */
  dimensions?: number;
  /** 是否支持思考模式 */
  supportsThinking?: boolean;
  /** Ollama 特有：最大上下文数量 */
  numCtx?: number;
}

/**
 * LLM Provider 接口
 */
export interface LLMProvider {
  name: string;
  chat(params: ChatParams): Promise<ChatResponse>;
  chatStream(params: ChatParams): AsyncIterable<StreamChunk>;
  embed?(text: string, model?: string): Promise<number[]>;
  getAvailableModels(): ModelInfo[];
}

/**
 * LLM 错误类型
 */
export enum LLMErrorType {
  INVALID_API_KEY = 'INVALID_API_KEY',
  MODEL_NOT_FOUND = 'MODEL_NOT_FOUND',
  MODEL_NOT_AVAILABLE = 'MODEL_NOT_AVAILABLE',
  RATE_LIMIT = 'RATE_LIMIT',
  TIMEOUT = 'TIMEOUT',
  NETWORK_ERROR = 'NETWORK_ERROR',
  UNKNOWN = 'UNKNOWN',
}

/**
 * LLM 错误
 */
export class LLMError extends Error {
  constructor(
    public type: LLMErrorType,
    message: string,
    public provider?: string,
    public model?: string,
    public originalError?: unknown
  ) {
    super(message);
    this.name = 'LLMError';
  }
}

/**
 * Provider 配置
 */
export interface ProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  chatModels: ModelInfo[];
  embeddingModels?: ModelInfo[];
}
