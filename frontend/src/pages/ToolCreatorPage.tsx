/**
 * Tool Creator Page
 * 工具创建代理对话界面 - 与 AgentViewPage 风格一致
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Spin,
  Typography,
  Button,
  Space,
  theme,
  Alert,
  Tag,
  message,
  Drawer,
  List,
  Empty,
  Popconfirm,
} from 'antd';
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  ToolOutlined,
  HistoryOutlined,
  PlusOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import httpClient from '../api/client';
import { ChatBox } from '../components/chat';
import type { Message, AgentState } from '../types';

const { Title, Text } = Typography;
const { useToken } = theme;

interface ToolCreatorSession {
  id: string;
  status: string;
  collectedProps: Record<string, unknown>;
  messages: Array<{ role: string; content: string; timestamp: string }>;
  createdAt: string;
  updatedAt: string;
}

interface DuplicateTool {
  id: string;
  name: string;
  description: string;
  similarity: number;
  matchType: string;
}

interface Conversation {
  id: string;
  agentId: string;
  title: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

const SYSTEM_AGENT_CONFIG = {
  id: '001',
  name: '工具创建助手',
  description: '通过对话引导用户创建新工具',
  config: {
    ui: {
      adapter: 'chatbox',
      inputPlaceholder: '描述您想要创建的工具...',
      welcomeMessage: '您好！我是工具创建助手。请描述您想要创建的工具的功能，我会引导您完成创建过程。',
    },
  },
};

export const ToolCreatorPage: React.FC = () => {
  const navigate = useNavigate();
  const { token } = useToken();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingContent, setStreamingContent] = useState('');
  const [agentState, setAgentState] = useState<AgentState>({ status: 'idle' });
  const [isComplete, setIsComplete] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateTool[]>([]);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const response = await httpClient.get<{ items: any[] }>('/api/agents');
      return response.data.items;
    },
    refetchOnMount: 'always',
  });

  const toolCreatorAgent = agents.find((agent: any) => agent.isSystem && agent.subType === 'tool_creator');
  const toolCreatorAgentId = toolCreatorAgent?.id;

  const { data: conversations = [], isLoading: conversationsLoading } = useQuery<Conversation[]>({
    queryKey: ['tool-creator-conversations'],
    queryFn: async () => {
      if (!toolCreatorAgentId) return [];
      const response = await httpClient.get<Conversation[]>(`/api/conversations?agentId=${toolCreatorAgentId}`);
      return response.data;
    },
    enabled: historyDrawerOpen && !!toolCreatorAgentId,
  });

  const createSessionMutation = useMutation({
    mutationFn: async () => {
      const response = await httpClient.post<{ success: boolean; session: ToolCreatorSession; message: string }>(
        '/api/tool-creator/sessions'
      );
      return response.data;
    },
    onSuccess: (data) => {
      setSessionId(data.session.id);
      setMessages([
        {
          id: 'welcome',
          role: 'agent',
          content: data.message,
          timestamp: new Date(),
        },
      ]);
      setIsComplete(false);
      setDuplicates([]);
    },
    onError: (error: any) => {
      message.error(error.response?.data?.error || error.message || '创建会话失败');
    },
  });

  const deleteConversationMutation = useMutation({
    mutationFn: (convId: string) => httpClient.delete(`/api/conversations/${convId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tool-creator-conversations'] });
    },
  });

  useEffect(() => {
    if (!sessionId) {
      createSessionMutation.mutate();
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  const handleSendMessage = useCallback(async (content: string) => {
    if (!sessionId) {
      message.error('会话未就绪，请稍后重试');
      return;
    }

    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setAgentState({ status: 'streaming' });
    setStreamingContent('');

    try {
      const response = await fetch(`/api/tool-creator/sessions/${sessionId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify({ message: content, stream: true }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }

      const decoder = new TextDecoder();
      let fullContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.error) {
                throw new Error(data.error);
              }

              if (data.delta) {
                fullContent += data.delta;
                setStreamingContent(fullContent);
              }

              if (data.message) {
                fullContent = data.message;
                setStreamingContent(fullContent);
              }

              if (data.isComplete !== undefined) {
                setIsComplete(data.isComplete);
              }

              if (data.duplicateCheck?.hasDuplicate) {
                setDuplicates(data.duplicateCheck.duplicates);
              }
            } catch (parseError) {
              console.warn('Failed to parse SSE data:', line);
            }
          }
        }
      }

      const assistantMessage: Message = {
        id: `msg-${Date.now()}`,
        role: 'agent',
        content: fullContent,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
      setStreamingContent('');
      setAgentState({ status: 'idle' });
    } catch (err) {
      console.error('Send message error:', err);
      const errorMessage = (err as Error).message || '发送失败';
      setAgentState({ status: 'error', message: errorMessage });
      setStreamingContent('');
      
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: 'agent',
          content: `❌ 错误: ${errorMessage}`,
          timestamp: new Date(),
        },
      ]);
    }
  }, [sessionId]);

  const [createdToolId, setCreatedToolId] = useState<string | null>(null);

  const handleConfirmCreate = useCallback(async () => {
    if (!sessionId) return;

    setAgentState({ status: 'executing', currentStep: '创建工具...' });

    try {
      const response = await httpClient.post<{
        success: boolean;
        toolId?: string;
        error?: string;
      }>(`/api/tool-creator/sessions/${sessionId}/create`, { confirm: true });

      if (response.data.success && response.data.toolId) {
        setCreatedToolId(response.data.toolId);
        setIsComplete(false);
        queryClient.invalidateQueries({ queryKey: ['tools'] });
      } else {
        message.error(response.data.error || '创建失败');
      }
    } catch (error: any) {
      message.error(error.response?.data?.error || '创建失败');
    } finally {
      setAgentState({ status: 'idle' });
    }
  }, [sessionId, queryClient]);

  const handleGoTest = useCallback(() => {
    if (createdToolId) {
      navigate(`/tools/${createdToolId}/test`);
    }
  }, [createdToolId, navigate]);

  const handleGoTools = useCallback(() => {
    navigate('/tools');
  }, [navigate]);

  const handleNewSession = useCallback(() => {
    setMessages([]);
    setIsComplete(false);
    setDuplicates([]);
    setSessionId(null);
    setAgentState({ status: 'idle' });
    setStreamingContent('');
    setCreatedToolId(null);
  }, []);

  const handleCancel = useCallback(() => {
    setAgentState({ status: 'idle' });
    setStreamingContent('');
  }, []);

  const handleRetry = useCallback(() => {
    setAgentState({ status: 'idle' });
  }, []);

  const loadConversation = async (conversation: Conversation) => {
    setHistoryDrawerOpen(false);
    handleNewSession();
    
    try {
      const response = await httpClient.get<{ items: Message[] }>(`/api/conversations/${conversation.id}/messages`);
      if (response.data.items?.length > 0) {
        setMessages(response.data.items);
      }
    } catch {
      message.error('加载对话失败');
    }
  };

  const displayMessages = messages.map((msg) => ({
    ...msg,
    role: (msg.role === 'agent' ? 'agent' : msg.role) as 'user' | 'agent' | 'system' | 'error',
  }));

  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: token.colorBgContainer,
      }}
    >
      <div
        style={{
          padding: '12px 16px',
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Space>
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/tools')}
          />
          <Title level={5} style={{ margin: 0 }}>
            <ToolOutlined style={{ marginRight: 8 }} />
            {SYSTEM_AGENT_CONFIG.name}
          </Title>
          <Tag color="blue">系统</Tag>
        </Space>
        <Space>
          <Button
            type="text"
            icon={<HistoryOutlined />}
            onClick={() => setHistoryDrawerOpen(true)}
          >
            历史
          </Button>
          <Button
            type="text"
            icon={<PlusOutlined />}
            onClick={handleNewSession}
          >
            新对话
          </Button>
        </Space>
      </div>

      {duplicates.length > 0 && (
        <div style={{ padding: '8px 16px' }}>
          <Alert
            type="warning"
            title="检测到相似工具"
            description={
              <div>
                {duplicates.map((dup) => (
                  <div key={dup.id} style={{ marginBottom: 8 }}>
                    <Tag color="orange">{dup.name}</Tag>
                    <Text type="secondary">相似度: {(dup.similarity * 100).toFixed(0)}%</Text>
                    <br />
                    <Text>{dup.description}</Text>
                  </div>
                ))}
              </div>
            }
          />
        </div>
      )}

      {isComplete && (
        <div style={{ padding: '8px 16px' }}>
          <Alert
            type="success"
            title="信息收集完成"
            description="已收集到所有必要信息，可以创建工具。"
            action={
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={handleConfirmCreate}
                loading={agentState.status === 'executing'}
              >
                确认创建
              </Button>
            }
          />
        </div>
      )}

      {createdToolId && (
        <div style={{ padding: '8px 16px' }}>
          <Alert
            type="success"
            title="工具创建成功"
            description={`工具 ID: ${createdToolId}`}
            action={
              <Space>
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  onClick={handleGoTest}
                >
                  去测试
                </Button>
                <Button onClick={handleGoTools}>
                  返回列表
                </Button>
              </Space>
            }
          />
        </div>
      )}

      <div style={{ flex: 1, overflow: 'hidden' }}>
        {createSessionMutation.isPending ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
            <Spin size="large" />
          </div>
        ) : (
          <ChatBox
            messages={displayMessages}
            onSendMessage={handleSendMessage}
            onCancel={handleCancel}
            onRetry={handleRetry}
            loading={agentState.status === 'streaming'}
            streamingContent={streamingContent}
            state={agentState}
            placeholder={SYSTEM_AGENT_CONFIG.config.ui.inputPlaceholder}
          />
        )}
      </div>

      <Drawer
        title="历史对话"
        placement="right"
        onClose={() => setHistoryDrawerOpen(false)}
        open={historyDrawerOpen}
        width={400}
      >
        {conversationsLoading ? (
          <Spin />
        ) : conversations.length === 0 ? (
          <Empty description="暂无历史对话" />
        ) : (
          <List
            dataSource={conversations}
            renderItem={(conv) => (
              <List.Item
                actions={[
                  <Popconfirm
                    key="delete"
                    title="确定删除?"
                    onConfirm={() => deleteConversationMutation.mutate(conv.id)}
                  >
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>,
                ]}
                style={{ cursor: 'pointer' }}
                onClick={() => loadConversation(conv)}
              >
                <List.Item.Meta
                  title={conv.title || '未命名对话'}
                  description={new Date(conv.createdAt).toLocaleString()}
                />
              </List.Item>
            )}
          />
        )}
      </Drawer>
    </div>
  );
};

export default ToolCreatorPage;
