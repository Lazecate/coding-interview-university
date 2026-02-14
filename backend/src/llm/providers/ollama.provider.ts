import ollama, { Ollama } from 'ollama';
import type { ChatParams, ChatResponse, StreamChunk, ProviderConfig } from '../types.js';
import { BaseProvider } from '../base.provider.js';

/**
 * Ollama Provider 实现
 */
export class OllamaProvider extends BaseProvider {
  name = 'ollama' as const;

  private client: Ollama;

  constructor(config: ProviderConfig) {
    super(config);
    if (config.baseUrl) {
      this.client = new Ollama({ host: config.baseUrl });
    } else {
      this.client = ollama;
    }
  }

  /**
   * 获取模型的 numCtx 参数
   */
  private getNumCtx(modelId: string): number | undefined {
    const model = this.config.chatModels.find((m) => m.id === modelId);
    return model?.numCtx;
  }

  /**
   * 聊天接口
   */
  async chat(params: ChatParams): Promise<ChatResponse> {
    const model = this.validateChatModel(params.model);
    const numCtx = this.getNumCtx(params.model);
    const optionsNumCtx = params.options?.num_ctx as number | undefined;

    try {
      const response = await this.client.chat({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
        })),
        options: {
          temperature: params.temperature,
          num_ctx: numCtx || optionsNumCtx,
          top_p: params.topP,
        },
        stream: false,
      });

      return {
        id: `ollama-${Date.now()}`,
        model: response.model,
        content: response.message.content,
        usage: {
          promptTokens: response.prompt_eval_count || 0,
          completionTokens: response.eval_count || 0,
          totalTokens: (response.prompt_eval_count || 0) + (response.eval_count || 0),
        },
      };
    } catch (error) {
      this.handleError(error, params.model);
    }
  }

  /**
   * 流式聊天接口
   */
  async *chatStream(params: ChatParams): AsyncIterable<StreamChunk> {
    const model = this.validateChatModel(params.model);
    const numCtx = this.getNumCtx(params.model);
    const optionsNumCtx = params.options?.num_ctx as number | undefined;

    try {
      const stream = await this.client.chat({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
        })),
        options: {
          temperature: params.temperature,
          num_ctx: numCtx || optionsNumCtx,
          top_p: params.topP,
        },
        stream: true,
      });

      const id = `ollama-${Date.now()}`;
      for await (const chunk of stream) {
        yield {
          id,
          delta: chunk.message.content,
          isFinal: chunk.done || false,
        };
      }
    } catch (error) {
      this.handleError(error, params.model);
    }
  }

  /**
   * Embedding 接口
   */
  async embed(text: string, model?: string): Promise<number[]> {
    const embeddingModel = model || this.getDefaultEmbeddingModel();
    if (!embeddingModel) {
      throw new Error('No embedding model configured for Ollama');
    }

    try {
      const response = await this.client.embed({
        model: embeddingModel,
        input: text,
      });

      return response.embeddings[0];
    } catch (error) {
      this.handleError(error, embeddingModel);
    }
  }
}
