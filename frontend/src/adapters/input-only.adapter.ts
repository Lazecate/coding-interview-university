/**
 * InputOnly 适配器
 * 支持单次输入、结果展示
 */
import { BaseAdapter } from './base.adapter';
import type {
  InputOnlyAdapterConfig,
  RenderData,
  UserInput,
  AgentState,
  Message,
} from '../types';

export class InputOnlyAdapter extends BaseAdapter {
  type = 'input_only' as const;
  private lastResult: Message | null = null;
  private placeholder: string;

  constructor(config?: Partial<InputOnlyAdapterConfig>) {
    super();
    this.placeholder = config?.placeholder ?? '请输入...';
  }

  initialize(config: InputOnlyAdapterConfig): void {
    this.config = config;
    this.lastResult = null;
  }

  render(data: RenderData): void {
    this.currentState = data.state;
    if (data.messages.length > 0) {
      const lastMessage = data.messages[data.messages.length - 1];
      if (lastMessage.role === 'agent') {
        this.lastResult = lastMessage;
      }
    }
  }

  submit(content: string, metadata?: Record<string, unknown>): void {
    const input: UserInput = { content, metadata };
    this.emitInput(input);
  }

  updateState(state: AgentState): void {
    this.currentState = state;
  }

  getLastResult(): Message | null {
    return this.lastResult;
  }

  getPlaceholder(): string {
    return this.placeholder;
  }

  clear(): void {
    this.lastResult = null;
  }

  destroy(): void {
    super.destroy();
    this.lastResult = null;
  }
}

export default InputOnlyAdapter;
