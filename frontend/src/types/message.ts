/**
 * 消息类型定义
 */

export type MessageRole = 'user' | 'agent' | 'system' | 'error';

export interface MessageMetadata {
  model?: string;
  tokens?: number;
  latency?: number;
  provider?: string;
}

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: Date;
  metadata?: MessageMetadata;
  sessionId?: string;
}

export interface StreamingChunk {
  id: string;
  delta: string;
  isFinal: boolean;
}
