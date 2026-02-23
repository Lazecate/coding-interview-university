/**
 * ChatBox 组件
 * 完整聊天界面，集成消息列表和输入框
 * 支持语音设置和文件上传
 */
import React, { useState, useCallback, useEffect } from 'react';
import { Spin, Alert, Space, Button, Popover, Typography } from 'antd';
import { ReloadOutlined, StopOutlined, SettingOutlined, CheckCircleOutlined, CloseCircleOutlined } from '@ant-design/icons';
import { MessageList } from './MessageList';
import { InputBox } from './InputBox';
import { TTSSettings, useTTS } from './Message';
import { useAppStore } from '../../stores';
import type { Message, AgentState } from '../../types';
import type { ExecutionEvent } from '../../types/skill';
import type { UploadFile } from 'antd/es/upload/interface';

const { Text } = Typography;

interface FileUploadConfig {
  enabled: boolean;
  accept?: string;
  maxSize?: number;
  multiple?: boolean;
}

interface ChatBoxProps {
  messages: Message[];
  onSendMessage: (content: string, files?: UploadFile[]) => void;
  onCancel?: () => void;
  onRetry?: () => void;
  loading?: boolean;
  streamingContent?: string;
  state?: AgentState;
  placeholder?: string;
  fileUpload?: FileUploadConfig;
  progressEvents?: ExecutionEvent[];
  className?: string;
}

export const ChatBox: React.FC<ChatBoxProps> = ({
  messages,
  onSendMessage,
  onCancel,
  onRetry,
  loading = false,
  streamingContent,
  state = { status: 'idle' },
  placeholder,
  fileUpload,
  progressEvents = [],
  className,
}) => {
  const { theme } = useAppStore();
  const [localMessages, setLocalMessages] = useState<Message[]>(messages);
  const { availableVoices, ttsConfig, setTtsConfig, stopPlaying } = useTTS();

  const truncateText = (text: string, maxLen: number = 150): string => {
    if (text.length <= maxLen) return text;
    return text.substring(0, maxLen) + '...';
  };

  const formatDuration = (ms: number): string => {
    const seconds = ms / 1000;
    if (seconds < 60) {
      return `${seconds.toFixed(1)}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = (seconds % 60).toFixed(0);
    return `${minutes}m ${remainingSeconds}s`;
  };

  const formatProgressEvent = (event: ExecutionEvent): React.ReactNode => {
    const { type, data } = event;
    
    switch (type) {
      case 'skill_start':
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Text strong style={{ color: '#1890ff' }}>▶</Text>
            <Text>正在执行 Skill: <Text strong>{data.skillName || data.skillId}</Text></Text>
          </div>
        );
      case 'skill_complete':
        return data.status === 'completed' 
          ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircleOutlined style={{ color: '#52c41a' }} />
              <Text type="success">Skill 执行完成 ({formatDuration(data.duration || 0)})</Text>
            </div>
          )
          : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CloseCircleOutlined style={{ color: '#ff4d4f' }} />
              <Text type="danger">Skill 执行失败</Text>
            </div>
          );
      case 'workflow_selected':
        return (
          <div style={{ paddingLeft: 16 }}>
            <Text type="secondary">📋 使用工作流: <Text>{data.workflowName || data.workflowId}</Text></Text>
          </div>
        );
      case 'step_start':
        return (
          <div style={{ paddingLeft: 32, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: '#1890ff', fontSize: 10 }}>●</Text>
            <Text type="secondary">正在执行: {data.stepName} ({data.stepType})...</Text>
          </div>
        );
      case 'step_complete':
        return (
          <div style={{ paddingLeft: 32 }}>
            {data.status === 'completed' ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 12 }} />
                  <Text type="success" style={{ fontSize: 12 }}>{data.stepName} 完成 ({formatDuration(data.duration || 0)})</Text>
                </div>
                {data.output && (
                  <Text type="secondary" style={{ fontSize: 11, paddingLeft: 20 }}>
                    → 输出: {truncateText(typeof data.output === 'string' ? data.output : JSON.stringify(data.output))}
                  </Text>
                )}
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CloseCircleOutlined style={{ color: '#ff4d4f', fontSize: 12 }} />
                <Text type="danger" style={{ fontSize: 12 }}>{data.stepName} 执行失败</Text>
              </div>
            )}
          </div>
        );
      case 'branch_selected':
        return (
          <div style={{ paddingLeft: 32 }}>
            <Text type="secondary">├─ 进入分支: <Text italic>{data.branchName}</Text></Text>
          </div>
        );
      case 'tool_start':
        return (
          <div style={{ paddingLeft: 48, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: '#1890ff', fontSize: 8 }}>●</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>调用工具: {data.toolName || data.toolId}...</Text>
          </div>
        );
      case 'tool_complete':
        return (
          <div style={{ paddingLeft: 48 }}>
            {data.status === 'completed' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 10 }} />
                <Text type="success" style={{ fontSize: 11 }}>{data.toolName || data.toolId} 完成 ({formatDuration(data.duration || 0)})</Text>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CloseCircleOutlined style={{ color: '#ff4d4f', fontSize: 10 }} />
                <Text type="danger" style={{ fontSize: 11 }}>{data.toolName || data.toolId} 执行失败</Text>
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  useEffect(() => {
    setLocalMessages(messages);
  }, [messages]);

  useEffect(() => {
    return () => {
      stopPlaying();
    };
  }, [stopPlaying]);

  const handleSend = useCallback(
    (content: string, files?: UploadFile[]) => {
      stopPlaying();
      const userMessage: Message = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: files && files.length > 0 
          ? `${content}\n\n[附件: ${files.map(f => f.name).join(', ')}]`
          : content,
        timestamp: new Date(),
      };
      setLocalMessages((prev) => [...prev, userMessage]);
      onSendMessage(content, files);
    },
    [onSendMessage, stopPlaying]
  );

  const isProcessing = state.status === 'thinking' || state.status === 'executing' || state.status === 'streaming';

  return (
    <div
      className={className}
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: theme === 'dark' ? '#1f1f1f' : '#fff',
        borderRadius: 8,
        border: '1px solid #f0f0f0',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '8px 16px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          justifyContent: 'flex-end',
          background: theme === 'dark' ? '#141414' : '#fafafa',
        }}
      >
        <Popover
          content={<TTSSettings config={ttsConfig} onChange={setTtsConfig} availableVoices={availableVoices} />}
          title={null}
          trigger="click"
          placement="bottomRight"
        >
          <Button type="text" icon={<SettingOutlined />} size="small">
            语音设置
          </Button>
        </Popover>
      </div>

      {state.status === 'error' && (
        <Alert
          type="error"
          message="发生错误"
          description={state.message}
          action={
            onRetry && (
              <Button size="small" icon={<ReloadOutlined />} onClick={onRetry}>
                重试
              </Button>
            )
          }
          style={{ margin: 16 }}
        />
      )}

      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <MessageList
          messages={localMessages}
          loading={loading}
          streamingContent={streamingContent}
        />
      </div>

      {(progressEvents.length > 0 || isProcessing) && (
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid #f0f0f0',
            background: theme === 'dark' ? '#141414' : '#fafafa',
            maxHeight: 200,
            overflowY: 'auto',
          }}
        >
          {progressEvents.length > 0 && (
            <>
              <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>
                执行进度
              </Text>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {progressEvents.map((event, index) => (
                  <div key={`${event.type}-${index}`}>
                    {formatProgressEvent(event)}
                  </div>
                ))}
              </div>
            </>
          )}
          {isProcessing && progressEvents.length === 0 && (
            <Space>
              <Spin size="small" />
              <span>
                {state.status === 'thinking' && '思考中...'}
                {state.status === 'executing' && `执行中: ${state.currentStep || ''}`}
                {state.status === 'streaming' && '生成中...'}
              </span>
            </Space>
          )}
          {isProcessing && onCancel && (
            <div style={{ marginTop: 8, textAlign: 'right' }}>
              <Button
                size="small"
                danger
                icon={<StopOutlined />}
                onClick={onCancel}
              >
                取消
              </Button>
            </div>
          )}
        </div>
      )}

      <div style={{ borderTop: '1px solid #f0f0f0' }}>
        <InputBox
          onSend={handleSend}
          placeholder={placeholder}
          disabled={isProcessing}
          loading={loading}
          fileUpload={fileUpload}
        />
      </div>
    </div>
  );
};

export default ChatBox;
