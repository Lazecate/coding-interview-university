/**
 * 基础 UI 适配器
 * 提供通用的适配器功能
 */
import type {
  UIAdapter,
  UIConfig,
  RenderData,
  UserInput,
  UserAction,
  AgentState,
} from '../types';

export abstract class BaseAdapter implements UIAdapter {
  protected config: UIConfig | null = null;
  protected inputCallbacks: ((input: UserInput) => void)[] = [];
  protected actionCallbacks: ((action: UserAction) => void)[] = [];
  protected currentState: AgentState = { status: 'idle' };

  abstract type: 'chatbox' | 'input_only' | 'api' | 'autonomous';

  initialize(config: UIConfig): void {
    this.config = config;
  }

  render(_data?: RenderData): void {
    void _data;
  }

  onUserInput(callback: (input: UserInput) => void): void {
    this.inputCallbacks.push(callback);
  }

  onUserAction(callback: (action: UserAction) => void): void {
    this.actionCallbacks.push(callback);
  }

  updateState(state: AgentState): void {
    this.currentState = state;
  }

  destroy(): void {
    this.config = null;
    this.inputCallbacks = [];
    this.actionCallbacks = [];
  }

  protected emitInput(input: UserInput): void {
    this.inputCallbacks.forEach((callback) => callback(input));
  }

  protected emitAction(action: UserAction): void {
    this.actionCallbacks.forEach((callback) => callback(action));
  }
}

export default BaseAdapter;
