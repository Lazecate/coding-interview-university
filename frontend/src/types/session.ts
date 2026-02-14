/**
 * Session 类型定义
 */

export type SessionStatus = 'active' | 'inactive' | 'archived';

export interface SessionContext {
  history?: {
    role: string;
    content: string;
  }[];
  variables?: Record<string, unknown>;
}

export interface Session {
  id: string;
  agentId: string;
  conversationId: string;
  status: SessionStatus;
  context: SessionContext;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSessionInput {
  agentId: string;
  context?: SessionContext;
  conversationId?: string;
}

export interface SendMessageInput {
  content: string;
  stream?: boolean;
}
