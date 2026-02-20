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
    const timeout = params.options?.timeout as number | undefined;

    try {
      const controller = new AbortController();
      const timeoutId = timeout ? setTimeout(() => controller.abort(), timeout) : undefined;

      const response = await this.client.messages.create({
        model: params.model,
        max_tokens: params.maxTokens || 4096,
        system,
        messages: otherMessages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
      }, {
        signal: controller.signal,
      });

      if (timeoutId) {
        clearTimeout(timeoutId);
      }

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
    const timeout = params.options?.timeout as number | undefined;

    console.log('[AnthropicProvider] chatStream params:', {
      model: params.model,
      messagesCount: params.messages.length,
      hasTools: !!params.tools,
      toolsCount: params.tools?.length,
    });

    try {
      const controller = new AbortController();
      const timeoutId = timeout ? setTimeout(() => controller.abort(), timeout) : undefined;

      // Anthropic tools 格式转换
      const anthropicTools = params.tools?.map(t => ({
        name: t.function.name,
        description: t.function.description,
        input_schema: {
          type: 'object' as const,
          ...(t.function.parameters as Record<string, unknown>),
        },
      }));

      const stream = this.client.messages.stream({
        model: params.model,
        max_tokens: params.maxTokens || 4096,
        system,
        messages: otherMessages.map((m) => {
          const msg: any = {
            role: m.role as 'user' | 'assistant',
            content: m.content,
          };
          
          // 处理 tool_calls
          if (m.toolCalls && m.toolCalls.length > 0) {
            msg.content = [
              ...(m.content ? [{ type: 'text', text: m.content }] : []),
              ...m.toolCalls.map(tc => ({
                type: 'tool_use',
                id: tc.id,
                name: tc.function.name,
                input: JSON.parse(tc.function.arguments),
              })),
            ];
          }
          
          // 处理 tool_call_id (tool result)
          if (m.toolCallId) {
            msg.content = [
              {
                type: 'tool_result',
                tool_use_id: m.toolCallId,
                content: m.content,
              },
            ];
          }
          
          return msg;
        }),
        tools: anthropicTools,
      }, {
        signal: controller.signal,
      });

      let id = '';
      let accumulatedToolCalls: Array<{ id: string; name: string; input: any }> = [];
      
      for await (const event of stream) {
        if (event.type === 'content_block_start') {
          const block = event.content_block as any;
          if (block.type === 'tool_use') {
            accumulatedToolCalls.push({
              id: block.id || `tool_${accumulatedToolCalls.length}`,
              name: block.name || '',
              input: {},
            });
          }
        }
        
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          id = event.index.toString();
          yield {
            id,
            delta: event.delta.text,
            isFinal: false,
          };
        }
        
        // 处理 tool_use 的 input delta
        if (event.type === 'content_block_delta' && (event.delta as any).type === 'input_json_delta') {
          const idx = event.index;
          if (idx < accumulatedToolCalls.length) {
            const delta = event.delta as any;
            try {
              accumulatedToolCalls[idx].input = {
                ...accumulatedToolCalls[idx].input,
                ...JSON.parse(delta.partial_json || '{}'),
              };
            } catch {
              // 忽略 JSON 解析错误
            }
          }
        }
      }

      if (timeoutId) {
        clearTimeout(timeoutId);
      }

      // 构建最终的 toolCalls
      let toolCallDeltas: StreamChunk['toolCallDeltas'];
      if (accumulatedToolCalls.length > 0) {
        toolCallDeltas = accumulatedToolCalls.map(tc => ({
          id: tc.id,
          type: 'function' as const,
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.input),
          },
        }));
        console.log('[AnthropicProvider] Tool calls completed:', toolCallDeltas);
      }

      yield {
        id,
        delta: '',
        toolCallDeltas,
        isFinal: true,
      };
      
      console.log('[AnthropicProvider] Stream completed');
    } catch (error) {
      console.error('[AnthropicProvider] Stream error:', error);
      this.handleError(error, params.model);
    }
  }
}
