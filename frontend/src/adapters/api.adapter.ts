/**
 * API 适配器
 * 无用户界面，用于程序调用
 */
import { BaseAdapter } from './base.adapter';
import type {
  ApiAdapterConfig,
  RenderData,
  UserInput,
  AgentState,
  Message,
} from '../types';

export class ApiAdapter extends BaseAdapter {
  type = 'api' as const;
  private lastResponse: Message | null = null;
  private onResponseCallback: ((message: Message) => void) | null = null;

  initialize(config: ApiAdapterConfig): void {
    this.config = config;
    this.lastResponse = null;
  }

  render(data: RenderData): void {
    this.currentState = data.state;
    if (data.messages.length > 0) {
      const lastMessage = data.messages[data.messages.length - 1];
      if (lastMessage.role === 'agent') {
        this.lastResponse = lastMessage;
        this.onResponseCallback?.(lastMessage);
      }
    }
  }

  send(content: string, metadata?: Record<string, unknown>): void {
    const input: UserInput = { content, metadata };
    this.emitInput(input);
  }

  updateState(state: AgentState): void {
    this.currentState = state;
  }

  onResponse(callback: (message: Message) => void): void {
    this.onResponseCallback = callback;
  }

  getLastResponse(): Message | null {
    return this.lastResponse;
  }

  destroy(): void {
    super.destroy();
    this.lastResponse = null;
    this.onResponseCallback = null;
  }
}

export default ApiAdapter;
