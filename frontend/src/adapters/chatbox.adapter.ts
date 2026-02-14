/**
 * Chatbox 适配器
 * 支持多轮对话、流式输出、工具调用展示
 */
import { BaseAdapter } from './base.adapter';
import type {
  ChatboxAdapterConfig,
  RenderData,
  UserInput,
  AgentState,
  Message,
  StreamingChunk,
} from '../types';

export class ChatboxAdapter extends BaseAdapter {
  type = 'chatbox' as const;
  private messages: Message[] = [];
  private streamingContent = '';
  private maxHistory: number;

  constructor(config?: Partial<ChatboxAdapterConfig>) {
    super();
    this.maxHistory = config?.maxHistory ?? 100;
  }

  initialize(config: ChatboxAdapterConfig): void {
    this.config = config;
    this.messages = [];
    this.streamingContent = '';
  }

  render(data: RenderData): void {
    this.messages = data.messages.slice(-this.maxHistory);
    this.currentState = data.state;

    if (data.streamingChunk) {
      this.handleStreaming(data.streamingChunk);
    }
  }

  sendMessage(content: string, metadata?: Record<string, unknown>): void {
    const input: UserInput = { content, metadata };
    this.emitInput(input);
  }

  cancel(): void {
    this.emitAction({ type: 'cancel' });
  }

  retry(): void {
    this.emitAction({ type: 'retry' });
  }

  regenerate(): void {
    this.emitAction({ type: 'regenerate' });
  }

  updateState(state: AgentState): void {
    this.currentState = state;
  }

  getMessages(): Message[] {
    return this.messages;
  }

  getStreamingContent(): string {
    return this.streamingContent;
  }

  clearHistory(): void {
    this.messages = [];
    this.streamingContent = '';
  }

  private handleStreaming(chunk: StreamingChunk): void {
    this.streamingContent += chunk.delta;
    if (chunk.isFinal) {
      this.streamingContent = '';
    }
  }

  destroy(): void {
    super.destroy();
    this.messages = [];
    this.streamingContent = '';
  }
}

export default ChatboxAdapter;
