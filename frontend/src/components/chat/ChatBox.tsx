/**
 * ChatBox 组件
 * 完整聊天界面，集成消息列表和输入框
 * 支持语音设置和文件上传
 */
import React, { useState, useCallback, useEffect } from 'react';
import { Spin, Alert, Space, Button, Popover } from 'antd';
import { ReloadOutlined, StopOutlined, SettingOutlined } from '@ant-design/icons';
import { MessageList } from './MessageList';
import { InputBox } from './InputBox';
import { TTSSettings, useTTS } from './Message';
import { useAppStore } from '../../stores';
import type { Message, AgentState } from '../../types';
import type { UploadFile } from 'antd/es/upload/interface';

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
  className,
}) => {
  const { theme } = useAppStore();
  const [localMessages, setLocalMessages] = useState<Message[]>(messages);
  const { availableVoices, ttsConfig, setTtsConfig, stopPlaying } = useTTS();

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

      {isProcessing && (
        <div
          style={{
            padding: '8px 16px',
            borderTop: '1px solid #f0f0f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: theme === 'dark' ? '#141414' : '#fafafa',
          }}
        >
          <Space>
            <Spin size="small" />
            <span>
              {state.status === 'thinking' && '思考中...'}
              {state.status === 'executing' && `执行中: ${state.currentStep || ''}`}
              {state.status === 'streaming' && '生成中...'}
            </span>
          </Space>
          {onCancel && (
            <Button
              size="small"
              danger
              icon={<StopOutlined />}
              onClick={onCancel}
            >
              取消
            </Button>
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
