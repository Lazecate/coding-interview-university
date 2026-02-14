/**
 * MessageList 组件
 * 消息列表容器，支持滚动加载和自动滚动
 * 支持语音播放功能
 */
import React, { useEffect, useRef } from 'react';
import { Empty, Spin } from 'antd';
import { MessageItem, useTTS } from './Message';
import type { Message } from '../../types';

interface MessageListProps {
  messages: Message[];
  loading?: boolean;
  autoScroll?: boolean;
  streamingContent?: string;
  className?: string;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  loading = false,
  autoScroll = true,
  streamingContent,
  className,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const { playingMessageId, playMessage } = useTTS();

  useEffect(() => {
    if (autoScroll && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, streamingContent, autoScroll]);

  if (loading && messages.length === 0) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100%',
        }}
      >
        <Spin tip="加载中..." />
      </div>
    );
  }

  if (messages.length === 0 && !streamingContent) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100%',
        }}
      >
        <Empty description="暂无消息" />
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      className={className}
      style={{
        height: '100%',
        overflowY: 'auto',
        padding: '16px',
      }}
    >
      {messages.map((msg) => (
        <MessageItem
          key={msg.id}
          msg={msg}
          playingMessageId={playingMessageId}
          onPlayMessage={playMessage}
        />
      ))}
      {streamingContent && (
        <MessageItem
          msg={{
            id: 'streaming',
            role: 'agent',
            content: streamingContent,
            timestamp: new Date(),
          }}
          showMetadata={false}
          playingMessageId={playingMessageId}
          onPlayMessage={playMessage}
        />
      )}
    </div>
  );
};

export default MessageList;
