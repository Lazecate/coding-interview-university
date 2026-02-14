import OpenAI from 'openai';
import type { ChatParams, ChatResponse, StreamChunk, ProviderConfig } from '../types.js';
import { BaseProvider } from '../base.provider.js';

/**
 * 智谱云 Provider 实现
 * 使用 OpenAI 兼容接口
 */
export class ZhipuProvider extends BaseProvider {
  name = 'zhipu' as const;

  private client: OpenAI;

  constructor(config: ProviderConfig) {
    super(config);
    this.checkApiKey();
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl || 'https://open.bigmodel.cn/api/paas/v4',
    });
  }

  /**
   * 聊天接口
   */
  async chat(params: ChatParams): Promise<ChatResponse> {
    const model = this.validateChatModel(params.model);

    try {
      const thinking = params.options?.thinking as { type: string } | undefined;

      const response = await this.client.chat.completions.create({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
        })),
        temperature: params.temperature,
        max_tokens: params.maxTokens,
        top_p: params.topP,
        stream: false,
        ...(thinking ? { thinking } : {}),
      });

      const choice = response.choices[0];
      const message = choice.message as any;

      return {
        id: response.id,
        model: response.model,
        content: message.content || '',
        reasoningContent: message.reasoning_content,
        usage: {
          promptTokens: response.usage?.prompt_tokens || 0,
          completionTokens: response.usage?.completion_tokens || 0,
          totalTokens: response.usage?.total_tokens || 0,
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

    try {
      const thinking = params.options?.thinking as { type: string } | undefined;

      const stream = await this.client.chat.completions.create({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
        })),
        temperature: params.temperature,
        max_tokens: params.maxTokens,
        top_p: params.topP,
        stream: true,
        ...(thinking ? { thinking } : {}),
      });

      let id = '';
      for await (const chunk of stream) {
        id = chunk.id;
        const delta = chunk.choices[0]?.delta as any;
        const content = delta?.content || '';
        const reasoningContent = delta?.reasoning_content || '';
        const isFinal = chunk.choices[0]?.finish_reason === 'stop';

        if (content || reasoningContent || isFinal) {
          yield {
            id,
            delta: content,
            reasoningDelta: reasoningContent,
            isFinal,
          };
        }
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
      throw new Error('No embedding model configured for Zhipu');
    }

    this.validateEmbeddingModel(embeddingModel);

    try {
      const response = await this.client.embeddings.create({
        model: embeddingModel,
        input: text,
      });

      return response.data[0].embedding;
    } catch (error) {
      this.handleError(error, embeddingModel);
    }
  }
}
