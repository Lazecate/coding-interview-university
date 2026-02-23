/**
 * Agent 独立访问页面
 * 支持 ChatBox 和 InputOnly 两种交互方式
 * 支持历史对话和新建对话
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Spin, Typography, Alert, Button, Space, theme, Drawer, List, Empty, Popconfirm, Input, message } from 'antd';
import { ArrowLeftOutlined, HistoryOutlined, PlusOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { agentApi, sessionApi } from '../api';
import { ChatBox } from '../components/chat';
import httpClient from '../api/client';
import type { Agent, Message, AgentState, AgentUIConfig } from '../types';
import type { ExecutionEvent } from '../types/skill';
import type { UploadFile } from 'antd/es/upload/interface';

const { Title, Text } = Typography;
const { useToken } = theme;

interface Conversation {
  id: string;
  agentId: string;
  title: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  sessions?: { id: string; createdAt: string }[];
}

interface LLMProvider {
  id: string;
  name: string;
  type: string;
  baseUrl: string;
  models: string[];
  defaultModel?: string;
}

export const AgentViewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { token } = useToken();
  const queryClient = useQueryClient();
  
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingContent, setStreamingContent] = useState('');
  const [agentState, setAgentState] = useState<AgentState>({ status: 'idle' });
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [progressEvents, setProgressEvents] = useState<ExecutionEvent[]>([]);

  const { data: agent, isLoading, error } = useQuery<Agent | null>({
    queryKey: ['agent', id],
    queryFn: async () => {
      if (!id) return null;
      const response = await agentApi.get(id);
      return response.data;
    },
    enabled: !!id,
    refetchOnMount: 'always',
  });

  const { data: llmProviders = [] } = useQuery<LLMProvider[]>({
    queryKey: ['llm-providers'],
    queryFn: async () => {
      const response = await httpClient.get<LLMProvider[]>('/api/llm-providers');
      return response.data;
    },
  });

  const { data: conversations = [], isLoading: conversationsLoading } = useQuery<Conversation[]>({
    queryKey: ['conversations', id],
    queryFn: async () => {
      const response = await httpClient.get<Conversation[]>(`/api/conversations?agentId=${id}`);
      return response.data;
    },
    enabled: !!id && historyDrawerOpen,
  });

  const deleteConversationMutation = useMutation({
    mutationFn: (convId: string) => httpClient.delete(`/api/conversations/${convId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations', id] });
      if (conversationId) {
        setConversationId(null);
        setSessionId(null);
        sessionIdRef.current = null;
        setMessages([]);
      }
    },
  });

  const updateTitleMutation = useMutation({
    mutationFn: ({ convId, title }: { convId: string; title: string }) =>
      httpClient.put(`/api/conversations/${convId}`, { title }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations', id] });
      setEditingTitle(null);
    },
  });

  useEffect(() => {
    if (conversationId && !sessionId) {
      createSession();
    }
  }, [conversationId, sessionId]);

  const createSession = async (convId?: string) => {
    const targetConversationId = convId || conversationId;
    if (!agent || !targetConversationId) return;
    
    try {
      const response = await sessionApi.create({
        agentId: agent.id,
        context: {},
        conversationId: targetConversationId,
      });
      const newSessionId = response.data.id;
      if (newSessionId) {
        setSessionId(newSessionId);
        sessionIdRef.current = newSessionId;
      }
      return newSessionId || null;
    } catch (err) {
      console.error('Failed to create session:', err);
      return null;
    }
  };

  const loadConversation = async (conversation: Conversation) => {
    console.log('[AgentViewPage] Loading conversation:', conversation.id);
    
    setConversationId(conversation.id);
    setHistoryDrawerOpen(false);
    setSessionId(null);
    sessionIdRef.current = null;
    setAgentState({ status: 'idle' });
    setStreamingContent('');
    
    try {
      const response = await httpClient.get<{ items: Message[] }>(`/api/conversations/${conversation.id}/messages`);
      const loadedMessages = response.data.items || [];
      
      console.log('[AgentViewPage] Loaded messages:', loadedMessages.length);
      
      const formattedMessages = loadedMessages.map((msg: any) => ({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        timestamp: new Date(msg.createdAt || msg.timestamp),
      }));
      
      setMessages(formattedMessages);
    } catch (err) {
      console.error('[AgentViewPage] Failed to load messages:', err);
      setMessages([]);
    }
  };

  const handleNewConversation = useCallback(() => {
    setMessages([]);
    setConversationId(null);
    setSessionId(null);
    sessionIdRef.current = null;
    setAgentState({ status: 'idle' });
    setStreamingContent('');
  }, []);

  const handleSendMessage = useCallback(async (content: string, files?: UploadFile[]) => {
    let currentSessionId: string | null = sessionIdRef.current;
    
    console.log('[AgentViewPage] handleSendMessage called:', {
      urlId: id,
      agentId: agent?.id,
      areEqual: id === agent?.id,
      filesCount: files?.length,
      filesDetail: files?.map(f => ({ name: f.name, uid: f.uid, hasOriginFileObj: !!(f as any).originFileObj })),
    });
    
    // 处理文件上传
    let uploadedFiles: Array<{ name: string; path: string }> = [];
    if (files && files.length > 0) {
      setAgentState({ status: 'streaming' });
      setStreamingContent('正在上传文件...');
      
      for (const file of files) {
        const formData = new FormData();
        // 使用 originFileObj 获取真实的 File 对象
        const realFile: File | undefined = (file as any).originFileObj || file;
        
        if (!realFile) {
          console.error('[AgentViewPage] No valid file object for:', file.name);
          message.error(`文件对象无效: ${file.name}`);
          continue;
        }
        
        console.log('[AgentViewPage] Uploading file:', {
          name: file.name,
          realFileName: realFile.name,
          realFileSize: realFile.size,
          realFileType: realFile.type,
        });
        
        formData.append('file', realFile);
        
        try {
          const uploadResponse = await httpClient.post<{ files: Array<{ path: string; filename: string }> }>(
            '/api/files/upload',
            formData
          );
          
          console.log('[AgentViewPage] Upload response:', uploadResponse);
          
          if (uploadResponse.data.files?.[0]?.path) {
            uploadedFiles.push({
              name: file.name,
              path: uploadResponse.data.files[0].path,
            });
            console.log('[AgentViewPage] File uploaded successfully:', file.name, '->', uploadResponse.data.files[0].path);
          } else {
            console.error('[AgentViewPage] Upload response missing path:', uploadResponse.data);
            message.error(`文件上传响应异常: ${file.name}`);
          }
        } catch (err) {
          console.error('[AgentViewPage] Failed to upload file:', file.name, err);
          message.error(`文件上传失败: ${file.name} - ${err instanceof Error ? err.message : '未知错误'}`);
        }
      }
      
      setStreamingContent('');
      
      // 如果有文件但上传全部失败，提示用户
      if (uploadedFiles.length === 0 && files.length > 0) {
        message.warning('所有文件上传失败，请重试');
        setAgentState({ status: 'idle' });
        return;
      }
    }
    
    if (!currentSessionId) {
      if (!conversationId) {
        try {
          const convResponse = await httpClient.post<Conversation>('/api/conversations', {
            agentId: id,
          });
          const newConvId = convResponse.data.id!;
          if (!newConvId) throw new Error('Failed to create conversation');
          
          setConversationId(newConvId);
          queryClient.invalidateQueries({ queryKey: ['conversations', id] });
          
          const sessionResponse = await sessionApi.create({
            agentId: id!,
            context: {},
            conversationId: newConvId!,
          });
          currentSessionId = sessionResponse.data.id!;
          setSessionId(currentSessionId);
          sessionIdRef.current = currentSessionId;
        } catch (err) {
          console.error('[AgentViewPage] Failed to create conversation:', err);
          message.error('创建对话失败');
          return;
        }
      } else {
        try {
          const sessionResponse = await sessionApi.create({
            agentId: id!,
            context: {},
            conversationId: conversationId!,
          });
          const sessId = sessionResponse.data.id;
          if (!sessId) throw new Error('Failed to create session');
          
          currentSessionId = sessId;
          setSessionId(currentSessionId);
          sessionIdRef.current = currentSessionId;
        } catch (err) {
          console.error('[AgentViewPage] Failed to create session:', err);
          message.error('创建会话失败');
          return;
        }
      }
    }
    
    if (!currentSessionId) {
      message.error('会话创建失败');
      return;
    }
    
    // 构建用户消息内容
    let messageContent = content;
    if (uploadedFiles.length > 0) {
      const fileInfo = uploadedFiles.map(f => `[文件: ${f.name}, 路径: ${f.path}]`).join('\n');
      messageContent = `${content}\n\n${fileInfo}`;
    }
    
    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: files && files.length > 0 
        ? `${content}\n\n[附件: ${files.map(f => f.name).join(', ')}]`
        : content,
      timestamp: new Date(),
    };
    
    setMessages(prev => [...prev, userMessage]);
    setAgentState({ status: 'streaming' });
    setStreamingContent('');
    setProgressEvents([]);
    
    try {
      const response = await fetch(`/api/sessions/${currentSessionId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify({ 
          content: messageContent, 
          stream: true,
          files: uploadedFiles,
        }),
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
      let messageId = '';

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

              if (data.progressEvent) {
                setProgressEvents(prev => [...prev, data.progressEvent]);
              }

              if (data.delta) {
                fullContent += data.delta;
                setStreamingContent(fullContent);
              }

              if (data.isFinal && data.messageId) {
                messageId = data.messageId;
              }
            } catch (parseError) {
              console.warn('Failed to parse SSE data:', line);
            }
          }
        }
      }

      const assistantMessage: Message = {
        id: messageId || `msg-${Date.now()}`,
        role: 'agent',
        content: fullContent,
        timestamp: new Date(),
      };
      
      setMessages(prev => [...prev, assistantMessage]);
      setStreamingContent('');
      setAgentState({ status: 'idle' });

      if (conversationId && messages.length === 0) {
        await httpClient.post(`/api/conversations/${conversationId}/generate-title`, {});
        queryClient.invalidateQueries({ queryKey: ['conversations', id] });
      }
    } catch (err) {
      console.error('Send message error:', err);
      setAgentState({ status: 'error', message: (err as Error).message || '发送失败' });
      setStreamingContent('');
    }
  }, [conversationId, messages.length, id, queryClient]);

  const handleCancel = useCallback(() => {
    setAgentState({ status: 'idle' });
    setStreamingContent('');
  }, []);

  const handleRetry = useCallback(() => {
    setAgentState({ status: 'idle' });
  }, []);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div style={{ padding: 24 }}>
        <Alert
          type="error"
          message="Agent 不存在"
          description="未找到指定的 Agent，请检查链接是否正确"
          action={
            <Button onClick={() => navigate('/agents')}>
              返回列表
            </Button>
          }
        />
      </div>
    );
  }

  if (agent.isSystem) {
    if (agent.subType === 'tool_creator') {
      navigate('/tools/creator', { replace: true });
      return null;
    }
    if (agent.subType === 'skill_creator') {
      navigate('/skills/creator', { replace: true });
      return null;
    }
  }

  const adapter = agent.config?.ui?.adapter || 'chatbox';
  const uiConfig: AgentUIConfig = agent.config?.ui || {
    adapter: 'chatbox',
    theme: 'auto',
    showStatus: true,
    allowRetry: true,
    allowRegenerate: true,
  };
  const provider = llmProviders.find(p => p.id === agent.config?.model?.provider);
  const welcomeMessage = uiConfig.welcomeMessage || `你好！我是 ${agent.name}，有什么可以帮助你的吗？`;

  if (adapter === 'api' || adapter === 'autonomous') {
    return (
      <div style={{ padding: 24, maxWidth: 600, margin: '0 auto' }}>
        <Alert
          type="info"
          message="此 Agent 不支持前端访问"
          description={`该 Agent 的交互方式为 ${adapter === 'api' ? 'API 调用' : '自动运行'}，请通过 API 访问`}
          action={
            <Button onClick={() => navigate('/agents')}>
              返回列表
            </Button>
          }
        />
      </div>
    );
  }

  const displayMessages = messages.length === 0 && !streamingContent
    ? [{ id: 'welcome', role: 'agent' as const, content: welcomeMessage, timestamp: new Date() }]
    : messages;

  return (
    <div style={{ 
      height: '100vh', 
      display: 'flex', 
      flexDirection: 'column',
      background: token.colorBgContainer,
    }}>
      <div style={{ 
        padding: '12px 16px', 
        borderBottom: `1px solid ${token.colorBorderSecondary}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <Space>
          <Button 
            type="text" 
            icon={<ArrowLeftOutlined />} 
            onClick={() => navigate('/agents')}
          />
          <>
            <Title level={5} style={{ margin: 0 }}>{agent.name}</Title>
            {provider && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {provider.name} / {agent.config?.model?.modelId}
              </Text>
            )}
          </>
        </Space>
        <Space>
          <Button 
            type="text" 
            icon={<HistoryOutlined />} 
            onClick={() => setHistoryDrawerOpen(true)}
            title="历史对话"
          >
            历史
          </Button>
          <Button 
            type="text" 
            icon={<PlusOutlined />} 
            onClick={handleNewConversation}
            title="新对话"
          >
            新对话
          </Button>
        </Space>
      </div>
      
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <ChatBox
          messages={displayMessages}
          onSendMessage={handleSendMessage}
          onCancel={handleCancel}
          onRetry={handleRetry}
          loading={agentState.status === 'streaming'}
          streamingContent={streamingContent}
          state={agentState}
          placeholder={uiConfig.inputPlaceholder || '输入消息...'}
          progressEvents={progressEvents}
          fileUpload={{
            enabled: (agent.config?.capabilities?.allowedTools?.length ?? 0) > 0,
            accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.gif',
            maxSize: 10,
            multiple: true,
          }}
        />
      </div>

      <Drawer
        title="历史对话"
        open={historyDrawerOpen}
        onClose={() => setHistoryDrawerOpen(false)}
        width={400}
      >
        <Button 
          type="dashed" 
          block 
          icon={<PlusOutlined />}
          onClick={handleNewConversation}
          style={{ marginBottom: 16 }}
        >
          开始新对话
        </Button>

        <List
          loading={conversationsLoading}
          dataSource={conversations}
          renderItem={(conversation) => (
            <List.Item
              actions={[
                <Button
                  key="edit"
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingTitle(conversation.id);
                    setNewTitle(conversation.title || '');
                  }}
                />,
                <Popconfirm
                  key="delete"
                  title="确定删除此对话？"
                  onConfirm={(e) => {
                    e?.stopPropagation();
                    deleteConversationMutation.mutate(conversation.id);
                  }}
                >
                  <Button 
                    type="text" 
                    danger 
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Popconfirm>,
              ]}
              onClick={() => loadConversation(conversation)}
              style={{ cursor: 'pointer' }}
            >
              <List.Item.Meta
                title={
                  editingTitle === conversation.id ? (
                    <Space onClick={(e) => e.stopPropagation()}>
                      <Input
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        style={{ width: 150 }}
                        size="small"
                      />
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => updateTitleMutation.mutate({ convId: conversation.id, title: newTitle })}
                      >
                        保存
                      </Button>
                    </Space>
                  ) : (
                    conversation.title || '新对话'
                  )
                }
                description={new Date(conversation.updatedAt).toLocaleString()}
              />
            </List.Item>
          )}
          locale={{ emptyText: <Empty description="暂无历史对话" /> }}
        />
      </Drawer>
    </div>
  );
};

export default AgentViewPage;
