/**
 * Chat 聊天页面
 */
import React, { useState, useCallback } from 'react';
import { Card, Button, Empty, message, Spin } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChatBox } from '../components/chat';
import { sessionApi, agentApi } from '../api';
import type { Session, Message, AgentState } from '../types';

const ChatPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const [agentState, setAgentState] = useState<AgentState>({ status: 'idle' });

  const { data: agents } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const response = await agentApi.list();
      return response.data.items;
    },
    refetchOnMount: 'always',
  });

  const { data: sessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => {
      const response = await sessionApi.list();
      return response.data;
    },
    refetchOnMount: 'always',
  });

  const { data: sessionMessages = [], refetch: refetchMessages } = useQuery({
    queryKey: ['messages', selectedSessionId],
    queryFn: async () => {
      if (!selectedSessionId) return [];
      const response = await sessionApi.getMessages(selectedSessionId);
      return response.data.items;
    },
    enabled: !!selectedSessionId,
  });

  const createSessionMutation = useMutation({
    mutationFn: async () => {
      if (!agents || agents.length === 0) {
        throw new Error('请先创建一个 Agent');
      }
      return sessionApi.create({
        agentId: agents[0].id,
        context: {},
      });
    },
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      setSelectedSessionId(response.data.id);
    },
    onError: (error: Error) => {
      message.error(error.message || '创建会话失败');
    },
  });

  const deleteSessionMutation = useMutation({
    mutationFn: (id: string) => sessionApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      if (selectedSessionId) {
        setSelectedSessionId(null);
      }
      message.success('删除成功');
    },
    onError: (error: Error) => {
      message.error(`删除失败: ${error.message}`);
    },
  });

  const sendMessageMutation = useMutation({
    mutationFn: (content: string) => {
      if (!selectedSessionId) return Promise.reject('No session selected');
      return sessionApi.sendMessage(selectedSessionId, { content, stream: true });
    },
  });

  const handleSendMessage = useCallback(
    (content: string) => {
      setAgentState({ status: 'streaming' });
      setStreamingContent('');
      sendMessageMutation.mutate(content, {
        onSuccess: () => {
          refetchMessages();
          setAgentState({ status: 'idle' });
          setStreamingContent('');
        },
        onError: () => {
          setAgentState({ status: 'error', message: '发送失败' });
          setStreamingContent('');
        },
      });
    },
    [sendMessageMutation, refetchMessages]
  );

  const handleCancel = useCallback(() => {
    setAgentState({ status: 'idle' });
    setStreamingContent('');
  }, []);

  const messages: Message[] = sessionMessages || [];

  return (
    <div style={{ height: 'calc(100vh - 150px)', display: 'flex', gap: 16 }}>
      <div style={{ width: 280, flexShrink: 0 }}>
        <Card
          title="会话列表"
          extra={
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => createSessionMutation.mutate()}
              loading={createSessionMutation.isPending}
              disabled={!agents || agents.length === 0}
            >
              新建
            </Button>
          }
          style={{ height: '100%' }}
          styles={{ body: { padding: 0, overflow: 'auto', height: 'calc(100% - 57px)' } }}
        >
          {sessionsLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
              <Spin />
            </div>
          ) : (
            sessions?.map((session: Session) => (
              <div
                key={session.id}
                onClick={() => setSelectedSessionId(session.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  cursor: 'pointer',
                  background: selectedSessionId === session.id ? '#e6f4ff' : 'transparent',
                  borderBottom: '1px solid #f0f0f0',
                  transition: 'background 0.2s',
                }}
              >
                <div>
                  <div style={{ fontWeight: 500 }}>会话 {session.id.slice(0, 8)}</div>
                  <div style={{ fontSize: 12, color: '#999' }}>
                    {new Date(session.createdAt).toLocaleDateString('zh-CN')}
                  </div>
                </div>
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteSessionMutation.mutate(session.id);
                  }}
                />
              </div>
            ))
          )}
        </Card>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {selectedSessionId ? (
          <ChatBox
            messages={messages}
            onSendMessage={handleSendMessage}
            onCancel={handleCancel}
            loading={sendMessageMutation.isPending}
            streamingContent={streamingContent}
            state={agentState}
          />
        ) : (
          <Card style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Empty description="请选择或创建一个会话" />
          </Card>
        )}
      </div>
    </div>
  );
};

export default ChatPage;
