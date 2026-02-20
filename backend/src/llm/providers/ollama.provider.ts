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
    const timeout = params.options?.timeout as number | undefined;

    console.log('[OllamaProvider] chat params:', {
      model: params.model,
      hasTools: !!params.tools,
      toolsCount: params.tools?.length,
    });

    try {
      const response = await this.client.chat({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
        })),
        tools: params.tools?.map(t => ({
          type: 'function',
          function: {
            name: t.function.name,
            description: t.function.description,
            parameters: t.function.parameters,
          },
        })),
        options: {
          temperature: params.temperature,
          num_ctx: numCtx || optionsNumCtx,
          top_p: params.topP,
        },
        stream: false,
      });

      const toolCalls = response.message.tool_calls?.map((tc: any, idx: number) => ({
        id: tc.id || `call_${idx}`,
        type: 'function' as const,
        function: {
          name: tc.function?.name || '',
          arguments: typeof tc.function?.arguments === 'string' 
            ? tc.function.arguments 
            : JSON.stringify(tc.function?.arguments || {}),
        },
      }));

      if (toolCalls && toolCalls.length > 0) {
        console.log('[OllamaProvider] Tool calls:', toolCalls.map(t => t.function.name));
      }

      return {
        id: `ollama-${Date.now()}`,
        model: response.model,
        content: response.message.content,
        toolCalls,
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
    const timeout = params.options?.timeout as number | undefined;

    console.log('[OllamaProvider] chatStream params:', {
      model: params.model,
      messagesCount: params.messages.length,
      hasTools: !!params.tools,
      toolsCount: params.tools?.length,
    });

    try {
      const stream = await this.client.chat({
        model: params.model,
        messages: params.messages.map((m) => ({
          role: m.role as 'system' | 'user' | 'assistant',
          content: m.content,
          tool_calls: m.toolCalls?.map(tc => ({
            function: {
              name: tc.function.name,
              arguments: JSON.parse(tc.function.arguments),
            },
          })),
        })),
        tools: params.tools?.map(t => ({
          type: 'function',
          function: {
            name: t.function.name,
            description: t.function.description,
            parameters: t.function.parameters,
          },
        })),
        options: {
          temperature: params.temperature,
          num_ctx: numCtx || optionsNumCtx,
          top_p: params.topP,
        },
        stream: true,
      });

      const id = `ollama-${Date.now()}`;
      let accumulatedToolCalls: Map<number, { id: string; name: string; arguments: string }> = new Map();
      
      for await (const chunk of stream) {
        const content = chunk.message.content || '';
        const finishReason = chunk.done ? 'stop' : undefined;
        
        // 处理工具调用
        if (chunk.message.tool_calls) {
          for (let idx = 0; idx < chunk.message.tool_calls.length; idx++) {
            const tc = chunk.message.tool_calls[idx];
            const existing = accumulatedToolCalls.get(idx) || { id: '', name: '', arguments: '' };
            
            if (tc.function?.name) existing.name = tc.function.name;
            if (tc.function?.arguments) {
              existing.arguments = typeof tc.function.arguments === 'string' 
                ? tc.function.arguments 
                : JSON.stringify(tc.function.arguments);
            }
            
            accumulatedToolCalls.set(idx, existing);
          }
        }
        
        // 检查是否有工具调用完成
        const hasToolCalls = accumulatedToolCalls.size > 0;
        const isFinal = chunk.done || false;
        
        let toolCallDeltas: StreamChunk['toolCallDeltas'];
        if (isFinal && hasToolCalls) {
          toolCallDeltas = Array.from(accumulatedToolCalls.values()).map((tc, idx) => ({
            id: tc.id || `call_${idx}`,
            type: 'function' as const,
            function: {
              name: tc.name,
              arguments: tc.arguments,
            },
          }));
          console.log('[OllamaProvider] Tool calls completed:', toolCallDeltas);
        }

        if (content || toolCallDeltas || isFinal) {
          yield {
            id,
            delta: content,
            toolCallDeltas,
            isFinal,
          };
        }
      }
      
      console.log('[OllamaProvider] Stream completed');
    } catch (error) {
      console.error('[OllamaProvider] Stream error:', error);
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
