/**
 * WebSocket 客户端
 * 支持消息队列、重连机制、心跳检测
 */

import type { StreamingChunk } from '../types';

const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:3000';

export type WebSocketEventType = 'message' | 'streaming' | 'tool_call' | 'progress' | 'error' | 'connected' | 'disconnected';

export interface WebSocketMessage {
  type: string;
  payload: Record<string, unknown>;
}

export interface WebSocketEventHandlers {
  onMessage?: (message: WebSocketMessage) => void;
  onStreaming?: (chunk: StreamingChunk) => void;
  onToolCall?: (data: { id: string; toolName: string; status: string; input: unknown; output?: unknown }) => void;
  onProgress?: (data: { executionId: string; step: string; progress: number; message: string }) => void;
  onError?: (error: { code: string; message: string; details?: unknown }) => void;
  onConnected?: () => void;
  onDisconnected?: () => void;
}

export interface WebSocketClientOptions {
  url?: string;
  reconnect?: boolean;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  heartbeatInterval?: number;
}

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnect: boolean;
  private reconnectInterval: number;
  private maxReconnectAttempts: number;
  private heartbeatInterval: number;
  private reconnectAttempts = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private messageQueue: WebSocketMessage[] = [];
  private handlers: WebSocketEventHandlers = {};

  constructor(options: WebSocketClientOptions = {}) {
    this.url = options.url || WS_BASE_URL;
    this.reconnect = options.reconnect ?? true;
    this.reconnectInterval = options.reconnectInterval ?? 3000;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 5;
    this.heartbeatInterval = options.heartbeatInterval ?? 30000;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.url);

        this.ws.onopen = () => {
          console.log('[WebSocket] Connected');
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          this.flushMessageQueue();
          this.handlers.onConnected?.();
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };

        this.ws.onerror = (error) => {
          console.error('[WebSocket] Error:', error);
          this.handlers.onError?.({
            code: 'WEBSOCKET_ERROR',
            message: 'WebSocket connection error',
          });
        };

        this.ws.onclose = () => {
          console.log('[WebSocket] Disconnected');
          this.stopHeartbeat();
          this.handlers.onDisconnected?.();

          if (this.reconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            console.log(`[WebSocket] Reconnecting... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
            setTimeout(() => this.connect(), this.reconnectInterval);
          }
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  disconnect(): void {
    this.reconnect = false;
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  send(message: WebSocketMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      this.messageQueue.push(message);
    }
  }

  on(handlers: WebSocketEventHandlers): void {
    this.handlers = { ...this.handlers, ...handlers };
  }

  off(event: WebSocketEventType): void {
    delete this.handlers[`on${event.charAt(0).toUpperCase() + event.slice(1)}` as keyof WebSocketEventHandlers];
  }

  private handleMessage(data: string): void {
    try {
      const message: WebSocketMessage = JSON.parse(data);
      const { type, payload } = message;

      switch (type) {
        case 'message':
          this.handlers.onMessage?.(message);
          break;

        case 'streaming':
          this.handlers.onStreaming?.({
            id: payload.id as string,
            delta: payload.chunk as string,
            isFinal: payload.is_final as boolean,
          });
          break;

        case 'tool_call':
          this.handlers.onToolCall?.({
            id: payload.id as string,
            toolName: payload.tool_name as string,
            status: payload.status as string,
            input: payload.input,
            output: payload.output,
          });
          break;

        case 'progress':
          this.handlers.onProgress?.({
            executionId: payload.execution_id as string,
            step: payload.step as string,
            progress: payload.progress as number,
            message: payload.message as string,
          });
          break;

        case 'error':
          this.handlers.onError?.({
            code: payload.code as string,
            message: payload.message as string,
            details: payload.details,
          });
          break;

        default:
          this.handlers.onMessage?.(message);
      }
    } catch (error) {
      console.error('[WebSocket] Failed to parse message:', error);
    }
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, this.heartbeatInterval);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private flushMessageQueue(): void {
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      if (message && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(message));
      }
    }
  }

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

export const createWebSocketClient = (options?: WebSocketClientOptions): WebSocketClient => {
  return new WebSocketClient(options);
};

export default WebSocketClient;
