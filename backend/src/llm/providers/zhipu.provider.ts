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
      }, {
        timeout: (params.options?.timeout as number) || 180000,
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

    console.log('[ZhipuProvider] chatStream params:', {
      model: params.model,
      messagesCount: params.messages.length,
      hasTools: !!params.tools,
      toolsCount: params.tools?.length,
    });

    try {
      const thinking = params.options?.thinking as { type: string } | undefined;

      const stream = await this.client.chat.completions.create({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
          tool_calls: m.toolCalls?.map(tc => ({
            id: tc.id,
            type: tc.type,
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments,
            },
          })),
          tool_call_id: m.toolCallId,
        })),
        temperature: params.temperature,
        max_tokens: params.maxTokens,
        top_p: params.topP,
        stream: true,
        tools: params.tools?.map(t => ({
          type: t.type,
          function: {
            name: t.function.name,
            description: t.function.description,
            parameters: t.function.parameters,
          },
        })),
        tool_choice: params.toolChoice,
        ...(thinking ? { thinking } : {}),
      }, {
        timeout: (params.options?.timeout as number) || 180000,
      });

      let id = '';
      let accumulatedToolCalls: Map<number, { id: string; name: string; arguments: string }> = new Map();
      
      for await (const chunk of stream) {
        id = chunk.id;
        const delta = chunk.choices[0]?.delta as any;
        const content = delta?.content || '';
        const reasoningContent = delta?.reasoning_content || '';
        const finishReason = chunk.choices[0]?.finish_reason;
        
        // 处理工具调用的增量更新
        if (delta?.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            const existing = accumulatedToolCalls.get(idx) || { id: '', name: '', arguments: '' };
            
            if (tc.id) existing.id = tc.id;
            if (tc.function?.name) existing.name = tc.function.name;
            if (tc.function?.arguments) existing.arguments += tc.function.arguments;
            
            accumulatedToolCalls.set(idx, existing);
          }
        }
        
        // isFinal 当 finish_reason 是 'stop' 或 'tool_calls' 时
        const isFinal = finishReason === 'stop' || finishReason === 'tool_calls';
        
        // 当 finish_reason 是 'tool_calls' 时，构建完整的 toolCalls
        let toolCallDeltas: StreamChunk['toolCallDeltas'];
        if (finishReason === 'tool_calls' && accumulatedToolCalls.size > 0) {
          toolCallDeltas = Array.from(accumulatedToolCalls.values()).map((tc, idx) => ({
            id: tc.id || `call_${idx}`,
            type: 'function' as const,
            function: {
              name: tc.name,
              arguments: tc.arguments,
            },
          }));
          console.log('[ZhipuProvider] Tool calls completed:', toolCallDeltas);
        }

        if (content || reasoningContent || toolCallDeltas || isFinal) {
          yield {
            id,
            delta: content,
            reasoningDelta: reasoningContent,
            toolCallDeltas,
            isFinal,
          };
        }
      }
      
      console.log('[ZhipuProvider] Stream completed');
    } catch (error) {
      console.error('[ZhipuProvider] Stream error:', error);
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
