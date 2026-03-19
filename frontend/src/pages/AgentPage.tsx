/**
 * Agent 管理页面
 * 支持完整的 Agent 配置：模型、能力、记忆、系统提示、UI 交互
 */
import React, { useState, useMemo } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Drawer,
  Form,
  Input,
  Select,
  InputNumber,
  Tag,
  Popconfirm,
  message,
  Tabs,
  Typography,
  Alert,
  Modal,
  Checkbox,
  Divider,
  Switch,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  RobotOutlined,
  CodeOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { agentApi, toolApi, skillApi, knowledgeApi } from '../api';
import httpClient from '../api/client';
import { MarkdownEditor } from '../components/ui/MarkdownEditor';
import { useAuthStore } from '../stores/authStore';
import type {
  Agent,
  AgentType,
  AgentStatus,
  AgentConfig,
  CreateAgentInput,
  UpdateAgentInput,
  UIAdapterType,
} from '../types';

const { TextArea } = Input;
const { Text, Link, Paragraph } = Typography;

interface LLMProvider {
  id: string;
  name: string;
  type: string;
  models: string[];
  embeddingModels: Array<{ id: string; name: string; dimensions: number }>;
  defaultModel?: string;
  maxTokens: number;
  temperature: number;
  ollamaConfig?: { numCtx?: number };
  isDefault: boolean;
  status: string;
}

const defaultConfig: AgentConfig = {
  model: {
    provider: '',
    modelId: '',
    temperature: 0.7,
    maxTokens: 4096,
  },
  capabilities: {
    type: 'chat',
    allowedSkills: [],
    allowedTools: [],
    allowedKnowledgeBases: [],
  },
  memory: {
    type: 'short_term',
    maxHistory: 20,
    longTerm: {
      enabled: false,
      topK: 5,
      threshold: 0.7,
    },
  },
  systemPrompt: '',
  ui: {
    adapter: 'chatbox',
    theme: 'auto',
    showStatus: true,
    allowRetry: true,
    allowRegenerate: true,
  },
};

const adapterLabels: Record<UIAdapterType, string> = {
  chatbox: 'ChatBox - 完整对话界面',
  input_only: 'InputOnly - 单次输入',
  api: 'API - 程序调用',
  autonomous: 'Autonomous - 自动运行',
};

const AgentPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { hasPermission, isAdmin } = useAuthStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [form] = Form.useForm();
  const [activeTab, setActiveTab] = useState('basic');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [selectedAgentForApi, setSelectedAgentForApi] = useState<Agent | null>(null);
  const [feishuBotEnabled, setFeishuBotEnabled] = useState(false);
  const [mentionEnabled, setMentionEnabled] = useState(false);
  const [hasModelTabChanges, setHasModelTabChanges] = useState(false);

  const canEdit = isAdmin() || hasPermission('agents', 'edit');

  const { data: agents, isLoading } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const response = await agentApi.list();
      return response.data.items;
    },
    refetchOnMount: 'always',
  });

  const { data: tools } = useQuery({
    queryKey: ['tools'],
    queryFn: async () => {
      const response = await toolApi.list();
      return response.data.items;
    },
    refetchOnMount: 'always',
  });

  const { data: skills } = useQuery({
    queryKey: ['skills'],
    queryFn: async () => {
      const response = await skillApi.list();
      return response.data.items;
    },
    refetchOnMount: 'always',
  });

  const { data: knowledgeBases } = useQuery({
    queryKey: ['knowledge-bases'],
    queryFn: () => knowledgeApi.listBases(),
    refetchOnMount: 'always',
  });

  const { data: llmProviders = [] } = useQuery<LLMProvider[]>({
    queryKey: ['llm-providers'],
    queryFn: async () => {
      const response = await httpClient.get<LLMProvider[]>('/api/llm-providers');
      return response.data.filter((p: LLMProvider) => p.status === 'active');
    },
  });

  const activeProviders = useMemo(() => {
    return llmProviders.filter(p => p.status === 'active');
  }, [llmProviders]);

  const defaultProvider = useMemo(() => {
    return activeProviders.find(p => p.isDefault) || activeProviders[0];
  }, [activeProviders]);

  const createMutation = useMutation({
    mutationFn: (input: CreateAgentInput) => agentApi.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agents'] });
      message.success('创建成功');
      setDrawerOpen(false);
      form.resetFields();
    },
    onError: (error: Error) => {
      message.error(`创建失败: ${error.message}`);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAgentInput }) =>
      agentApi.update(id, input),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['agents'] });
      queryClient.invalidateQueries({ queryKey: ['agent', variables.id] });
      message.success('更新成功');
      setDrawerOpen(false);
      setEditingAgent(null);
      form.resetFields();
    },
    onError: (error: Error) => {
      message.error(`更新失败: ${error.message}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => agentApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agents'] });
      message.success('删除成功');
    },
    onError: (error: Error) => {
      message.error(`删除失败: ${error.message}`);
    },
  });

  const handleCreate = () => {
    if (activeProviders.length === 0) {
      message.warning('请先在"服务设置"中添加 LLM 服务提供商');
      return;
    }
    
    setEditingAgent(null);
    const provider = defaultProvider;
    setSelectedProviderId(provider?.id || '');
    setHasModelTabChanges(false);
    
    form.setFieldsValue({
      name: '',
      description: '',
      type: 'chat',
      status: 'active',
      config: {
        model: {
          provider: provider?.id || '',
          modelId: provider?.defaultModel || provider?.models?.[0] || '',
          temperature: provider?.temperature ?? 0.7,
          maxTokens: provider?.maxTokens ?? 4096,
        },
        capabilities: {
          type: 'chat',
          allowedSkills: [],
          allowedTools: [],
          allowedKnowledgeBases: [],
        },
        memory: {
          type: 'short_term',
          maxHistory: 20,
          longTerm: {
            enabled: false,
            topK: 5,
            threshold: 0.7,
          },
        },
        systemPrompt: '',
        ui: defaultConfig.ui,
      },
      feishuMention: {
        enabled: false,
        keywords: '',
        userOpenIds: '',
        notifyBotIds: '',
      },
    });
    setActiveTab('basic');
    setDrawerOpen(true);
  };

  const handleEdit = (agent: Agent) => {
    setEditingAgent(agent);
    const providerId = agent.config?.model?.provider || '';
    setSelectedProviderId(providerId);
    setFeishuBotEnabled(agent.feishuBotEnabled ?? false);
    setMentionEnabled(agent.feishuMention?.enabled ?? false);
    setHasModelTabChanges(false);
    
    const baseConfig = agent.isSystem ? ({} as Partial<AgentConfig>) : defaultConfig;
    
    form.setFieldsValue({
      name: agent.name,
      description: agent.description,
      type: agent.type,
      status: agent.status,
      feishuAppId: agent.feishuAppId,
      feishuAppSecret: agent.feishuAppSecret,
      feishuBotEnabled: agent.feishuBotEnabled,
      feishuWorkspace: agent.feishuWorkspace,
      feishuMention: agent.feishuMention ? {
        enabled: agent.feishuMention.enabled,
        keywords: agent.feishuMention.keywords?.join(', ') || '',
        userOpenIds: agent.feishuMention.userOpenIds?.join(', ') || '',
        notifyBotIds: agent.feishuMention.notifyBotIds?.join(', ') || '',
      } : { enabled: false, keywords: '', userOpenIds: '', notifyBotIds: '' },
      config: {
        ...baseConfig,
        ...agent.config,
        model: {
          ...baseConfig.model,
          ...agent.config?.model,
        },
        capabilities: {
          ...baseConfig.capabilities,
          ...agent.config?.capabilities,
        },
        memory: {
          ...baseConfig.memory,
          ...agent.config?.memory,
        },
        ui: {
          ...baseConfig.ui,
          ...agent.config?.ui,
        },
      },
    });
    setActiveTab(agent.isSystem ? 'model' : 'basic');
    setDrawerOpen(true);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    
    const provider = activeProviders.find(p => p.id === values.config?.model?.provider) || defaultProvider;
    
    const modelConfig = hasModelTabChanges ? {
      provider: provider?.id || values.config?.model?.provider || '',
      modelId: values.config?.model?.modelId || provider?.defaultModel || provider?.models?.[0] || '',
      temperature: values.config?.model?.temperature ?? provider?.temperature ?? 0.7,
      maxTokens: values.config?.model?.maxTokens ?? provider?.maxTokens ?? 4096,
    } : null;
    
    console.log('[AgentPage] Submitting with model config:', modelConfig);
    
    // 编辑时保留已有配置，只更新修改的部分
    const existingConfig = editingAgent?.config;
    
    const config = {
      // 合并 model 配置（只有当用户实际修改了 LLM 配置时才更新）
      model: hasModelTabChanges && modelConfig
        ? {
            ...(existingConfig?.model || {}),
            ...modelConfig,
          }
        : existingConfig?.model || defaultConfig.model,
      capabilities: {
        type: values.type,
        allowedSkills: values.config?.capabilities?.allowedSkills !== undefined
          ? values.config.capabilities.allowedSkills
          : existingConfig?.capabilities?.allowedSkills ?? [],
        allowedTools: values.config?.capabilities?.allowedTools !== undefined
          ? values.config.capabilities.allowedTools
          : existingConfig?.capabilities?.allowedTools ?? [],
        allowedKnowledgeBases: values.config?.capabilities?.allowedKnowledgeBases !== undefined
          ? values.config.capabilities.allowedKnowledgeBases
          : existingConfig?.capabilities?.allowedKnowledgeBases ?? [],
      },
      memory: values.config?.memory ?? existingConfig?.memory ?? defaultConfig.memory,
      systemPrompt: values.config?.systemPrompt ?? existingConfig?.systemPrompt ?? '',
      ui: {
        ...defaultConfig.ui,
        ...existingConfig?.ui,
        ...values.config?.ui,
      },
    };
    
    const input: CreateAgentInput | UpdateAgentInput = {
      name: values.name,
      description: values.description,
      config,
      feishuAppId: values.feishuAppId,
      feishuAppSecret: values.feishuAppSecret,
      feishuBotEnabled: values.feishuBotEnabled,
      feishuWorkspace: values.feishuWorkspace,
      feishuMention: values.feishuMention?.enabled ? {
        enabled: true,
        keywords: values.feishuMention.keywords 
          ? values.feishuMention.keywords.split(',').map((k: string) => k.trim()).filter(Boolean)
          : [],
        userOpenIds: values.feishuMention.userOpenIds
          ? values.feishuMention.userOpenIds.split(',').map((id: string) => id.trim()).filter(Boolean)
          : [],
        notifyBotIds: values.feishuMention.notifyBotIds
          ? values.feishuMention.notifyBotIds.split(',').map((id: string) => id.trim()).filter(Boolean)
          : [],
      } : { enabled: false, keywords: [], userOpenIds: [], notifyBotIds: [] },
    };

    console.log('[AgentPage] Submitting feishuMention:', input.feishuMention);

    if (editingAgent) {
      if (!editingAgent.isSystem) {
        (input as UpdateAgentInput).type = values.type;
      }
      if (values.status) {
        (input as UpdateAgentInput).status = values.status;
      }
      updateMutation.mutate({ id: editingAgent.id, input });
    } else {
      (input as CreateAgentInput).type = values.type;
      if (values.status) {
        (input as CreateAgentInput).status = values.status;
      }
      createMutation.mutate(input as CreateAgentInput);
    }
  };

  const handleClose = () => {
    setDrawerOpen(false);
    setEditingAgent(null);
    form.resetFields();
  };

  const handleShowApiExample = (agent: Agent) => {
    setSelectedAgentForApi(agent);
    setApiModalOpen(true);
  };

  const handleOpenAgent = (agent: Agent) => {
    if (agent.isSystem && agent.subType === 'tool_creator') {
      navigate('/tools/creator');
      return;
    }
    navigate(`/agent/${agent.id}`);
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: Agent) => (
        <Space>
          <RobotOutlined />
          <Text strong>{name}</Text>
          {record.isSystem && <Tag color="blue">系统</Tag>}
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: AgentType) => {
        const typeColors: Record<AgentType, string> = {
          chat: 'blue',
          tool: 'green',
          skill: 'purple',
        };
        return <Tag color={typeColors[type]}>{type.toUpperCase()}</Tag>;
      },
    },
    {
      title: '交互方式',
      key: 'adapter',
      render: (_: unknown, record: Agent) => {
        const adapter = record.config?.ui?.adapter || 'chatbox';
        const adapterColors: Record<UIAdapterType, string> = {
          chatbox: 'blue',
          input_only: 'cyan',
          api: 'orange',
          autonomous: 'purple',
        };
        return <Tag color={adapterColors[adapter]}>{adapterLabels[adapter]}</Tag>;
      },
    },
    {
      title: '模型服务',
      key: 'model',
      render: (_: unknown, record: Agent) => {
        const provider = llmProviders.find(p => p.id === record.config?.model?.provider);
        return (
          <Space direction="vertical" size={0}>
            <Text>{provider?.name || record.config?.model?.provider}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {record.config?.model?.modelId}
            </Text>
          </Space>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: AgentStatus) => {
        const statusColors: Record<AgentStatus, string> = {
          created: 'default',
          active: 'success',
          suspended: 'warning',
          terminated: 'error',
        };
        return <Tag color={statusColors[status]}>{status}</Tag>;
      },
    },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: Agent) => {
        const adapter = record.config?.ui?.adapter || 'chatbox';
        const isInteractive = adapter === 'chatbox' || adapter === 'input_only';
        
        return (
          <Space>
            {(isInteractive || record.isSystem) && (
              <Button
                type="link"
                size="small"
                icon={<PlayCircleOutlined />}
                onClick={() => handleOpenAgent(record)}
              >
                打开
              </Button>
            )}
            {(adapter === 'api' || adapter === 'autonomous') && !record.isSystem && (
              <Button
                type="link"
                size="small"
                icon={<CodeOutlined />}
                onClick={() => handleShowApiExample(record)}
              >
                {adapter === 'api' ? '调用示例' : '配置说明'}
              </Button>
            )}
            {!record.isSystem && canEdit && (
              <>
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => handleEdit(record)}
                />
                <Popconfirm
                  title="确定删除?"
                  description="删除后无法恢复"
                  onConfirm={() => deleteMutation.mutate(record.id)}
                >
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </>
            )}
            {record.isSystem && record.editable?.model && canEdit && (
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={() => handleEdit(record)}
                title="配置模型"
              />
            )}
          </Space>
        );
      },
    },
  ];

  const tabItems = [
    {
      key: 'basic',
      label: '基础信息',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input placeholder="请输入 Agent 名称" disabled={editingAgent?.isSystem} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <TextArea rows={3} placeholder="请输入描述" disabled={editingAgent?.isSystem} />
          </Form.Item>
          <Form.Item
            name="type"
            label="类型"
            rules={[{ required: true, message: '请选择类型' }]}
          >
            <Select placeholder="请选择类型" disabled={editingAgent?.isSystem}>
              <Select.Option value="chat">Chat Agent - 仅对话</Select.Option>
              <Select.Option value="tool">Tool Agent - 对话 + Tool 调用</Select.Option>
              <Select.Option value="skill">Skill Agent - 对话 + Tool + Skill 编排</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select disabled={editingAgent?.isSystem}>
              <Select.Option value="created">已创建</Select.Option>
              <Select.Option value="active">活跃</Select.Option>
              <Select.Option value="suspended">暂停</Select.Option>
              <Select.Option value="terminated">终止</Select.Option>
            </Select>
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'model',
      label: '模型配置',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          {activeProviders.length === 0 ? (
            <Alert
              type="warning"
              showIcon
              message="未配置 LLM 服务"
              description={
                <span>
                  请先在 <Link href="/settings">服务设置</Link> 中添加 LLM 服务提供商
                </span>
              }
            />
          ) : (
            <>
              <Form.Item
                name={['config', 'model', 'provider']}
                label="模型服务"
                rules={[{ required: true, message: '请选择模型服务' }]}
              >
                <Select
                  placeholder="请选择 LLM 服务提供商"
                  onChange={(value) => {
                    setSelectedProviderId(value);
                    const provider = activeProviders.find(p => p.id === value);
                    form.setFieldsValue({
                      config: {
                        model: {
                          modelId: provider?.defaultModel || provider?.models?.[0] || '',
                        },
                      },
                    });
                    setHasModelTabChanges(true);
                  }}
                >
                  {activeProviders.map(p => (
                    <Select.Option key={p.id} value={p.id}>
                      <Space>
                        <span>{p.name}</span>
                        {p.isDefault && <Tag color="gold" style={{ marginLeft: 4 }}>默认</Tag>}
                      </Space>
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item
                name={['config', 'model', 'modelId']}
                label="模型"
                rules={[{ required: true, message: '请选择模型' }]}
              >
                <Select placeholder="请选择模型" showSearch onChange={() => setHasModelTabChanges(true)}>
                  {(activeProviders.find(p => p.id === selectedProviderId)?.models || []).map(m => (
                    <Select.Option key={m} value={m}>{m}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item
                name={['config', 'model', 'temperature']}
                label="温度"
                tooltip="控制输出的随机性，0-2 之间"
              >
                <InputNumber min={0} max={2} step={0.1} style={{ width: '100%' }} onChange={() => setHasModelTabChanges(true)} />
              </Form.Item>
              <Form.Item
                name={['config', 'model', 'maxTokens']}
                label="最大 Tokens"
              >
                <InputNumber min={1} max={128000} style={{ width: '100%' }} onChange={() => setHasModelTabChanges(true)} />
              </Form.Item>
            </>
          )}
        </Space>
      ),
    },
    {
      key: 'ui',
      label: '交互方式',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            name={['config', 'ui', 'adapter']}
            label="UI 交互方式"
            rules={[{ required: true, message: '请选择交互方式' }]}
            tooltip="不同交互方式有不同的访问方式"
          >
            <Select placeholder="请选择交互方式" disabled={editingAgent?.isSystem}>
              <Select.Option value="chatbox">
                <Space>
                  <Tag color="blue">ChatBox</Tag>
                  完整对话界面，支持多轮对话
                </Space>
              </Select.Option>
              <Select.Option value="input_only">
                <Space>
                  <Tag color="cyan">InputOnly</Tag>
                  单次输入，适合简单任务
                </Space>
              </Select.Option>
              <Select.Option value="api">
                <Space>
                  <Tag color="orange">API</Tag>
                  程序调用，无前端界面
                </Space>
              </Select.Option>
              <Select.Option value="autonomous">
                <Space>
                  <Tag color="purple">Autonomous</Tag>
                  自动运行，定时/事件触发
                </Space>
              </Select.Option>
            </Select>
          </Form.Item>
          
          <Form.Item
            noStyle
            shouldUpdate={(prev, curr) => prev.config?.ui?.adapter !== curr.config?.ui?.adapter}
          >
            {({ getFieldValue }) => {
              const adapter = getFieldValue(['config', 'ui', 'adapter']);
              const isInteractive = adapter === 'chatbox' || adapter === 'input_only';
              
              if (!isInteractive) return null;
              
              return (
                <>
                  <Form.Item name={['config', 'ui', 'theme']} label="主题">
                    <Select disabled={editingAgent?.isSystem}>
                      <Select.Option value="auto">跟随系统</Select.Option>
                      <Select.Option value="light">浅色</Select.Option>
                      <Select.Option value="dark">深色</Select.Option>
                    </Select>
                  </Form.Item>
                  <Form.Item name={['config', 'ui', 'welcomeMessage']} label="欢迎消息">
                    <Input placeholder="用户打开时显示的欢迎消息" disabled={editingAgent?.isSystem} />
                  </Form.Item>
                  <Form.Item name={['config', 'ui', 'inputPlaceholder']} label="输入框提示">
                    <Input placeholder="输入框的 placeholder 文字" disabled={editingAgent?.isSystem} />
                  </Form.Item>
                </>
              );
            }}
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'capabilities',
      label: '能力配置',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            name={['config', 'capabilities', 'allowedTools']}
            label="允许使用的工具"
          >
            <Select
              mode="multiple"
              placeholder="选择允许使用的工具"
              options={tools?.map((t) => ({ label: t.name, value: t.id }))}
              disabled={editingAgent?.isSystem}
            />
          </Form.Item>
          <Form.Item
            name={['config', 'capabilities', 'allowedSkills']}
            label="允许使用的技能"
          >
            <Select
              mode="multiple"
              placeholder="选择允许使用的技能"
              options={skills?.map((s) => ({ label: s.name, value: s.id }))}
              disabled={editingAgent?.isSystem}
            />
          </Form.Item>
          <Form.Item
            name={['config', 'capabilities', 'allowedKnowledgeBases']}
            label="允许查询的知识库"
            tooltip="Agent 可通过 search_knowledge_base 工具查询这些知识库"
          >
            <Select
              mode="multiple"
              placeholder="选择允许查询的知识库"
              options={knowledgeBases?.map((kb: { id: string; name: string; description?: string }) => ({
                label: kb.name,
                value: kb.id,
              }))}
              disabled={editingAgent?.isSystem}
            />
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'memory',
      label: '记忆配置',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            name={['config', 'memory', 'type']}
            label="记忆类型"
          >
            <Select placeholder="请选择记忆类型" disabled={editingAgent?.isSystem}>
              <Select.Option value="none">无记忆</Select.Option>
              <Select.Option value="short_term">短期记忆</Select.Option>
              <Select.Option value="long_term">长期记忆</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            noStyle
            shouldUpdate={(prev, curr) =>
              prev.config?.memory?.type !== curr.config?.memory?.type
            }
          >
            {({ getFieldValue }) => {
              const memoryType = getFieldValue(['config', 'memory', 'type']);
              if (memoryType === 'none') return null;
              return (
                <>
                  <Form.Item
                    name={['config', 'memory', 'maxHistory']}
                    label="短期记忆：最大历史消息数"
                  >
                    <InputNumber min={1} max={100} style={{ width: '100%' }} disabled={editingAgent?.isSystem} />
                  </Form.Item>
                  {memoryType === 'long_term' && (
                    <>
                      <Form.Item
                        name={['config', 'memory', 'longTerm', 'enabled']}
                        label="启用向量化长期记忆"
                        valuePropName="checked"
                        tooltip="对话结束后自动将历史对话压缩为摘要并向量化存储，下次对话时检索相关记忆注入 context"
                      >
                        <Switch disabled={editingAgent?.isSystem} />
                      </Form.Item>
                      <Form.Item
                        name={['config', 'memory', 'longTerm', 'topK']}
                        label="长期记忆检索数量"
                        tooltip="每次对话检索最相关的 N 条历史记忆"
                      >
                        <InputNumber min={1} max={20} defaultValue={5} style={{ width: '100%' }} disabled={editingAgent?.isSystem} />
                      </Form.Item>
                      <Form.Item
                        name={['config', 'memory', 'longTerm', 'threshold']}
                        label="长期记忆相似度阈值"
                        tooltip="只返回相似度高于此值的记忆（0-1，越高越严格）"
                      >
                        <InputNumber min={0} max={1} step={0.05} defaultValue={0.7} style={{ width: '100%' }} disabled={editingAgent?.isSystem} />
                      </Form.Item>
                    </>
                  )}
                </>
              );
            }}
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'prompt',
      label: '系统提示',
      children: (
        <Form.Item name={['config', 'systemPrompt']}>
          <MarkdownEditor
            height={300}
            placeholder="输入系统提示词，支持 Markdown 格式..."
            disabled={editingAgent?.isSystem}
          />
        </Form.Item>
      ),
    },
    {
      key: 'feishu',
      label: '飞书配置',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Alert
            type="info"
            showIcon
            message="飞书机器人配置"
            description="使用长连接模式，无需配置公网域名或加密密钥"
          />
          <Form.Item
            name="feishuAppId"
            label="飞书 App ID"
            rules={feishuBotEnabled ? [{ required: true, message: '请输入飞书 App ID' }] : []}
            tooltip="在飞书开放平台 → 应用详情 → 凭证与基础信息 获取"
          >
            <Input placeholder="cli_xxxxx" />
          </Form.Item>
          <Form.Item
            name="feishuAppSecret"
            label="飞书 App Secret"
            rules={feishuBotEnabled ? [{ required: true, message: '请输入飞书 App Secret' }] : []}
            tooltip="在飞书开放平台 → 应用详情 → 凭证与基础信息 获取"
          >
            <Input.Password placeholder="请输入 App Secret" />
          </Form.Item>
          <Form.Item
            name="feishuWorkspace"
            label="飞书工作空间"
            tooltip="飞书工作空间 URL，用于生成文档链接和指定文档保存位置。支持格式：https://xxx.feishu.cn 或 https://xxx.feishu.cn/drive/folder/folderToken"
          >
            <Input placeholder="https://yourcompany.feishu.cn" />
          </Form.Item>
          <Form.Item name="feishuBotEnabled" valuePropName="checked">
            <Checkbox checked={feishuBotEnabled} onChange={e => setFeishuBotEnabled(e.target.checked)}>
              启用飞书机器人
            </Checkbox>
          </Form.Item>
          
          {/* Mention 配置 */}
           {feishuBotEnabled && (
             <>
               <Divider>Mention 配置</Divider>
              <Alert
                type="info"
                showIcon
                message="关键词触发自动 @ 用户或机器人"
                description="当消息包含指定关键词时，回复会自动 @ 配置的用户或机器人"
              />
              <Form.Item name={['feishuMention', 'enabled']} valuePropName="checked">
                <Checkbox 
                  checked={mentionEnabled} 
                  onChange={e => setMentionEnabled(e.target.checked)}
                >
                  启用 Mention 功能
                </Checkbox>
              </Form.Item>
              {mentionEnabled && (
                <>
                  <Form.Item
                    name={['feishuMention', 'keywords']}
                    label="触发关键词"
                    tooltip="当消息包含这些关键词时，会自动 @ 配置的用户或机器人。多个关键词用逗号分隔"
                  >
                    <Input placeholder="@@跟进, @@提醒" />
                  </Form.Item>
                  <Form.Item
                    name={['feishuMention', 'userOpenIds']}
                    label="用户 Open ID"
                    tooltip="需要 @ 的用户 Open ID（人类用户，格式：ou_xxx），多个用户用逗号分隔。在飞书开放平台 → 用户管理 获取"
                  >
                    <Input placeholder="ou_xxxxx, ou_yyyyy" />
                  </Form.Item>
                  <Form.Item
                    name={['feishuMention', 'notifyBotIds']}
                    label="通知机器人 App ID"
                    tooltip="需要通知的机器人 App ID（格式：cli_xxx），多个机器人用逗号分隔。关键词触发后，系统将直接调用该机器人的 API 发送消息到当前群聊"
                  >
                    <Input placeholder="cli_xxxxx, cli_yyyyy" />
                  </Form.Item>
                </>
              )}
            </>
          )}
        </Space>
      ),
    },
  ];

  const renderApiModal = () => {
    if (!selectedAgentForApi) return null;
    
    const adapter = selectedAgentForApi.config?.ui?.adapter || 'api';
    
    if (adapter === 'autonomous') {
      return (
        <Modal
          title="Autonomous Agent 配置说明"
          open={apiModalOpen}
          onCancel={() => setApiModalOpen(false)}
          footer={null}
          width={600}
        >
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <Alert
              type="info"
              message="Autonomous Agent 会自动运行，无需手动触发"
            />
            
            <div>
              <Text strong>Agent ID:</Text>
              <Paragraph copyable style={{ marginBottom: 8 }}>
                {selectedAgentForApi.id}
              </Paragraph>
            </div>
            
            <div>
              <Text strong>触发方式:</Text>
              <ul>
                <li>定时触发: 配置 schedule 参数</li>
                <li>事件触发: 通过 API 调用触发</li>
              </ul>
            </div>
            
            <div>
              <Text strong>API 触发:</Text>
              <pre style={{ background: '#f5f5f5', padding: 12, borderRadius: 4, overflow: 'auto' }}>
{`POST /api/agents/${selectedAgentForApi.id}/trigger
Content-Type: application/json

{
  "input": { "data": "your input data" }
}`}
              </pre>
            </div>
          </Space>
        </Modal>
      );
    }
    
    return (
      <Modal
        title="API 调用示例"
        open={apiModalOpen}
        onCancel={() => setApiModalOpen(false)}
        footer={null}
        width={700}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <div>
            <Text strong>Agent ID:</Text>
            <Paragraph copyable style={{ marginBottom: 8 }}>
              {selectedAgentForApi.id}
            </Paragraph>
          </div>
          
          <div>
            <Text strong>创建会话:</Text>
            <pre style={{ background: '#f5f5f5', padding: 12, borderRadius: 4, overflow: 'auto' }}>
{`POST /api/sessions
Content-Type: application/json

{
  "agentId": "${selectedAgentForApi.id}",
  "context": {}
}`}
            </pre>
          </div>
          
          <div>
            <Text strong>发送消息:</Text>
            <pre style={{ background: '#f5f5f5', padding: 12, borderRadius: 4, overflow: 'auto' }}>
{`POST /api/sessions/{sessionId}/messages
Content-Type: application/json

{
  "content": "你好",
  "stream": true
}`}
            </pre>
          </div>
          
          <div>
            <Text strong>JavaScript 示例:</Text>
            <pre style={{ background: '#f5f5f5', padding: 12, borderRadius: 4, overflow: 'auto' }}>
{`const response = await fetch('${window.location.origin}/api/sessions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    agentId: '${selectedAgentForApi.id}',
    context: {}
  })
});

const session = await response.json();
console.log('Session:', session);`}
            </pre>
          </div>
          
          <div>
            <Text strong>cURL 示例:</Text>
            <pre style={{ background: '#f5f5f5', padding: 12, borderRadius: 4, overflow: 'auto' }}>
{`curl -X POST '${window.location.origin}/api/sessions' \\
  -H 'Content-Type: application/json' \\
  -d '{"agentId": "${selectedAgentForApi.id}", "context": {}}'`}
            </pre>
          </div>
        </Space>
      </Modal>
    );
  };

  return (
    <Card>
      <Space style={{ marginBottom: 16 }}>
        {canEdit && (
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            创建 Agent
          </Button>
        )}
      </Space>

      <Table
        columns={columns}
        dataSource={agents}
        rowKey="id"
        loading={isLoading}
      />

      <Drawer
        title={
          <Space>
            <RobotOutlined />
            {editingAgent ? '编辑 Agent' : '创建 Agent'}
          </Space>
        }
        open={drawerOpen}
        onClose={handleClose}
        width="50%"
        styles={{
          body: { padding: 0 },
        }}
        footer={
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            <Button onClick={handleClose}>取消</Button>
            <Button
              type="primary"
              onClick={handleSubmit}
              loading={createMutation.isPending || updateMutation.isPending}
              disabled={activeProviders.length === 0}
            >
              {editingAgent ? '保存' : '创建'}
            </Button>
          </Space>
        }
      >
        <div style={{ padding: '16px 24px' }}>
          <Form form={form} layout="vertical">
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={tabItems}
            />
          </Form>
        </div>
      </Drawer>
      
      {renderApiModal()}
    </Card>
  );
};

export default AgentPage;
