/**
 * UI 适配器类型定义
 */

import type { Message, StreamingChunk } from './message';

export type UIType = 'chatbox' | 'input_only' | 'api' | 'autonomous';

export interface UIConfig {
  type: UIType;
  agentId: string;
  sessionId?: string;
  showThinking?: boolean;
  showToolCalls?: boolean;
}

export interface UserInput {
  content: string;
  metadata?: Record<string, unknown>;
}

export interface UserAction {
  type: 'cancel' | 'retry' | 'edit' | 'regenerate';
  payload?: Record<string, unknown>;
}

export interface AgentState {
  status: 'idle' | 'thinking' | 'executing' | 'streaming' | 'error';
  currentStep?: string;
  progress?: number;
  message?: string;
}

export interface RenderData {
  messages: Message[];
  state: AgentState;
  streamingChunk?: StreamingChunk;
}

export interface UIAdapter {
  type: UIType;
  initialize(config: UIConfig): void;
  render(data: RenderData): void;
  onUserInput(callback: (input: UserInput) => void): void;
  onUserAction(callback: (action: UserAction) => void): void;
  updateState(state: AgentState): void;
  destroy(): void;
}

export interface ChatboxAdapterConfig extends UIConfig {
  type: 'chatbox';
  maxHistory?: number;
  autoScroll?: boolean;
}

export interface InputOnlyAdapterConfig extends UIConfig {
  type: 'input_only';
  placeholder?: string;
}

export interface ApiAdapterConfig extends UIConfig {
  type: 'api';
  callbackUrl?: string;
}

export interface AutonomousAdapterConfig extends UIConfig {
  type: 'autonomous';
  schedule?: string;
}
