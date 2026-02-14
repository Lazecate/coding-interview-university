import Anthropic from '@anthropic-ai/sdk';
import type { ChatParams, ChatResponse, StreamChunk, ProviderConfig } from '../types.js';
import { BaseProvider } from '../base.provider.js';

/**
 * Anthropic Provider 实现
 */
export class AnthropicProvider extends BaseProvider {
  name = 'anthropic' as const;

  private client: Anthropic;

  constructor(config: ProviderConfig) {
    super(config);
    this.checkApiKey();
    this.client = new Anthropic({
      apiKey: config.apiKey,
    });
  }

  /**
   * 提取 system 消息
   */
  private extractSystemMessage(messages: ChatParams['messages']): {
    system?: string;
    otherMessages: ChatParams['messages'];
  } {
    const systemMessage = messages.find((m) => m.role === 'system');
    const otherMessages = messages.filter((m) => m.role !== 'system');
    return {
      system: systemMessage?.content,
      otherMessages,
    };
  }

  /**
   * 聊天接口
   */
  async chat(params: ChatParams): Promise<ChatResponse> {
    const model = this.validateChatModel(params.model);
    const { system, otherMessages } = this.extractSystemMessage(params.messages);

    try {
      const response = await this.client.messages.create({
        model: params.model,
        max_tokens: params.maxTokens || 4096,
        system,
        messages: otherMessages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
      });

      const textContent = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('');

      return {
        id: response.id,
        model: response.model,
        content: textContent,
        usage: {
          promptTokens: response.usage.input_tokens,
          completionTokens: response.usage.output_tokens,
          totalTokens: response.usage.input_tokens + response.usage.output_tokens,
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
    const { system, otherMessages } = this.extractSystemMessage(params.messages);

    try {
      const stream = this.client.messages.stream({
        model: params.model,
        max_tokens: params.maxTokens || 4096,
        system,
        messages: otherMessages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
      });

      let id = '';
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          id = event.index.toString();
          yield {
            id,
            delta: event.delta.text,
            isFinal: false,
          };
        }
      }

      yield {
        id,
        delta: '',
        isFinal: true,
      };
    } catch (error) {
      this.handleError(error, params.model);
    }
  }
}
