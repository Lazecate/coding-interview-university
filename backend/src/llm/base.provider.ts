import type {
  LLMProvider,
  ChatParams,
  ChatResponse,
  StreamChunk,
  ModelInfo,
  ProviderConfig,
} from './types.js';
import { LLMError, LLMErrorType } from './types.js';
import { validateModel } from './config.js';

/**
 * 基础 Provider 抽象类
 * 提供通用的错误处理和模型验证逻辑
 */
export abstract class BaseProvider implements LLMProvider {
  abstract name: string;

  protected config: ProviderConfig;

  constructor(config: ProviderConfig) {
    this.config = config;
  }

  /**
   * 聊天接口（子类实现）
   */
  abstract chat(params: ChatParams): Promise<ChatResponse>;

  /**
   * 流式聊天接口（子类实现）
   */
  abstract chatStream(params: ChatParams): AsyncIterable<StreamChunk>;

  /**
   * 获取可用的模型列表
   */
  getAvailableModels(): ModelInfo[] {
    return [...this.config.chatModels, ...(this.config.embeddingModels || [])];
  }

  /**
   * 验证模型是否可用
   */
  protected validateChatModel(modelId: string): ModelInfo {
    const model = validateModel(modelId, this.config.chatModels);
    if (!model) {
      throw new LLMError(
        LLMErrorType.MODEL_NOT_AVAILABLE,
        `Model "${modelId}" is not available for provider "${this.name}". Available models: ${this.config.chatModels.map((m) => m.id).join(', ')}`,
        this.name,
        modelId
      );
    }
    return model;
  }

  /**
   * 验证 Embedding 模型是否可用
   */
  protected validateEmbeddingModel(modelId: string): ModelInfo {
    if (!this.config.embeddingModels) {
      throw new LLMError(
        LLMErrorType.MODEL_NOT_AVAILABLE,
        `Provider "${this.name}" does not support embedding models`,
        this.name,
        modelId
      );
    }
    const model = validateModel(modelId, this.config.embeddingModels);
    if (!model) {
      throw new LLMError(
        LLMErrorType.MODEL_NOT_AVAILABLE,
        `Embedding model "${modelId}" is not available for provider "${this.name}"`,
        this.name,
        modelId
      );
    }
    return model;
  }

  /**
   * 检查 API Key 是否配置
   */
  protected checkApiKey(): void {
    if (!this.config.apiKey) {
      throw new LLMError(
        LLMErrorType.INVALID_API_KEY,
        `API key is not configured for provider "${this.name}"`,
        this.name
      );
    }
  }

  /**
   * 处理错误
   */
  protected handleError(error: unknown, model?: string): never {
    if (error instanceof LLMError) {
      throw error;
    }

    const errorMessage = error instanceof Error ? error.message : String(error);

    if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
      throw new LLMError(
        LLMErrorType.INVALID_API_KEY,
        'Invalid API key',
        this.name,
        model,
        error
      );
    }

    if (errorMessage.includes('429') || errorMessage.includes('rate')) {
      throw new LLMError(
        LLMErrorType.RATE_LIMIT,
        'Rate limit exceeded',
        this.name,
        model,
        error
      );
    }

    if (errorMessage.includes('timeout') || errorMessage.includes('ETIMEDOUT')) {
      throw new LLMError(
        LLMErrorType.TIMEOUT,
        'Request timeout',
        this.name,
        model,
        error
      );
    }

    if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ENOTFOUND')) {
      throw new LLMError(
        LLMErrorType.NETWORK_ERROR,
        'Network error',
        this.name,
        model,
        error
      );
    }

    throw new LLMError(
      LLMErrorType.UNKNOWN,
      errorMessage,
      this.name,
      model,
      error
    );
  }

  /**
   * 获取默认的 Embedding 模型
   */
  protected getDefaultEmbeddingModel(): string | undefined {
    return this.config.embeddingModels?.[0]?.id;
  }
}
