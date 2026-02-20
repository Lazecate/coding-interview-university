/**
 * 消息类型定义
 */

export type MessageRole = 'user' | 'agent' | 'system' | 'error';

export interface ChartData {
  labels?: string[];
  datasets?: Array<{
    label?: string;
    data: number[];
    backgroundColor?: string;
    borderColor?: string;
    type?: 'line' | 'bar' | 'area' | 'pie';
  }>;
  type?: 'line' | 'bar' | 'area' | 'pie';
  data?: Array<Record<string, any>>;
}

export interface MessageMetadata {
  model?: string;
  tokens?: number;
  latency?: number;
  provider?: string;
  chartData?: ChartData;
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
