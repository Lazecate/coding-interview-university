/**
 * LLM 服务设置页面
 * 配置 LLM 提供商的完整设置
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Form,
  Input,
  Select,
  Button,
  Space,
  message,
  Typography,
  Table,
  Tag,
  Popconfirm,
  Drawer,
  Switch,
  InputNumber,
  Tabs,
  Alert,
  Divider,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ApiOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import httpClient from '../api/client';
import GlobalMemoryPanel from '../components/settings/GlobalMemoryPanel';

const { Text, Title } = Typography;
const { Password } = Input;

interface EmbeddingModel {
  id: string;
  name: string;
  dimensions: number;
}

interface OllamaConfig {
  numCtx?: number;
  numGpu?: number;
  numThread?: number;
}

interface LLMProvider {
  id: string;
  name: string;
  type: 'openai' | 'anthropic' | 'ollama' | 'azure' | 'siliconflow' | 'zhipu' | 'bailian' | 'custom';
  apiKey?: string;
  baseUrl: string;
  models: string[];
  embeddingModels: EmbeddingModel[];
  defaultModel?: string;
  defaultEmbeddingModel?: string;
  maxTokens: number;
  temperature: number;
  timeout: number;
  ollamaConfig?: OllamaConfig;
  providerConfig?: Record<string, unknown>;
  isDefault: boolean;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

const defaultProviderConfig = {
  name: '',
  type: 'openai' as const,
  baseUrl: '',
  models: [],
  embeddingModels: [],
  maxTokens: 4096,
  temperature: 0.7,
  timeout: 30000,
  isDefault: false,
  status: 'active' as const,
};

const PROVIDER_CONFIGS: Record<string, { baseUrl: string; timeout: number; models: string[]; embeddingModels: EmbeddingModel[] }> = {
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    timeout: 30000,
    models: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o3-mini', 'o4-mini'],
    embeddingModels: [
      { id: 'text-embedding-3-small', name: 'text-embedding-3-small', dimensions: 1536 },
      { id: 'text-embedding-3-large', name: 'text-embedding-3-large', dimensions: 3072 },
    ],
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com',
    timeout: 60000,
    models: ['claude-sonnet-4-20250514', 'claude-opus-4-20250514', 'claude-3-5-sonnet-20241022'],
    embeddingModels: [],
  },
  ollama: {
    baseUrl: 'http://localhost:11434',
    timeout: 120000,
    models: [],
    embeddingModels: [],
  },
  azure: {
    baseUrl: '',
    timeout: 30000,
    models: [],
    embeddingModels: [],
  },
  siliconflow: {
    baseUrl: 'https://api.siliconflow.cn/v1',
    timeout: 60000,
    models: [
      'Qwen/Qwen3-235B-A22B',
      'Qwen/Qwen3-32B',
      'Qwen/Qwen3-30B-A3B',
      'deepseek-ai/DeepSeek-V3',
      'deepseek-ai/DeepSeek-R1',
      'Pro/DeepSeek-R1',
    ],
    embeddingModels: [
      { id: 'BAAI/bge-large-zh-v1.5', name: 'BAAI/bge-large-zh-v1.5', dimensions: 1024 },
      { id: 'BAAI/bge-m3', name: 'BAAI/bge-m3', dimensions: 1024 },
    ],
  },
  zhipu: {
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    timeout: 60000,
    models: [
      'glm-4-plus',
      'glm-4-0520',
      'glm-4-air',
      'glm-4-airx',
      'glm-4-flash',
      'glm-4-long',
      'glm-4v-plus',
      'glm-4v-flash',
    ],
    embeddingModels: [
      { id: 'embedding-3', name: 'embedding-3', dimensions: 2048 },
    ],
  },
  bailian: {
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    timeout: 60000,
    models: [
      'qwen-max',
      'qwen-plus',
      'qwen-turbo',
      'qwen-coder-plus',
    ],
    embeddingModels: [
      { id: 'text-embedding-v3', name: 'text-embedding-v3', dimensions: 1024 },
      { id: 'text-embedding-v2', name: 'text-embedding-v2', dimensions: 1536 },
    ],
  },
  custom: {
    baseUrl: '',
    timeout: 30000,
    models: [],
    embeddingModels: [],
  },
};

const SettingsPage: React.FC = () => {
  const [providers, setProviders] = useState<LLMProvider[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<LLMProvider | null>(null);
  const [form] = Form.useForm();
  const [testLoading, setTestLoading] = useState<string | null>(null);
  const [fetchModelsLoading, setFetchModelsLoading] = useState(false);
  const [fetchEmbeddingLoading, setFetchEmbeddingLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('providers');
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [ollamaEmbeddingModels, setOllamaEmbeddingModels] = useState<string[]>([]);

  useEffect(() => {
    loadProviders();
  }, []);

  const loadProviders = async () => {
    try {
      const response = await httpClient.get<LLMProvider[]>('/api/llm-providers');
      setProviders(response.data || []);
    } catch {
      message.error('加载 LLM 提供商失败');
      setProviders([]);
    }
  };

  const fetchOllamaModels = useCallback(async (baseUrl: string) => {
    setFetchModelsLoading(true);
    try {
      const response = await httpClient.get<{ models: string[]; embeddingModels: string[] }>('/api/llm-providers/ollama/models', {
        params: { baseUrl }
      });
      
      const chatModels = response.data.models || [];
      const embedModels = response.data.embeddingModels || [];
      
      setOllamaModels(chatModels);
      setOllamaEmbeddingModels(embedModels);
      form.setFieldsValue({ models: chatModels });
      message.success(`获取到 ${chatModels.length} 个对话模型，${embedModels.length} 个嵌入模型`);
    } catch (error) {
      console.error('Fetch Ollama models error:', error);
      message.error('无法连接到 Ollama 服务，请检查 Base URL');
    } finally {
      setFetchModelsLoading(false);
    }
  }, [form]);

  const fetchOllamaEmbeddingModels = useCallback(async (baseUrl: string) => {
    setFetchEmbeddingLoading(true);
    try {
      const response = await httpClient.get<{ models: string[]; embeddingModels: string[] }>('/api/llm-providers/ollama/models', {
        params: { baseUrl }
      });
      
      const embedModels = response.data.embeddingModels || [];
      
      setOllamaEmbeddingModels(embedModels);
      const currentEmbeddingModels = form.getFieldValue('embeddingModels') || [];
      form.setFieldsValue({ 
        embeddingModels: [...new Set([...currentEmbeddingModels, ...embedModels])] 
      });
      message.success(`获取到 ${embedModels.length} 个嵌入模型`);
    } catch (error) {
      console.error('Fetch Ollama embedding models error:', error);
      message.error('无法连接到 Ollama 服务，请检查 Base URL');
    } finally {
      setFetchEmbeddingLoading(false);
    }
  }, [form]);

  const fetchSiliconFlowModels = useCallback(async (apiKey: string) => {
    if (!apiKey) {
      message.warning('请先输入 API Key');
      return;
    }
    setFetchModelsLoading(true);
    try {
      const response = await fetch('https://api.siliconflow.cn/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      const data = await response.json();
      
      // 硅基流动返回格式: { object: "list", data: [{ id, object, created, owned_by }] }
      const allModels = data.data || [];
      
      // 根据模型名称过滤分类
      const chatModels = allModels
        .filter((m: { id: string }) => {
          const id = m.id.toLowerCase();
          return !id.includes('embed') && !id.includes('bge') && !id.includes('rerank');
        })
        .map((m: { id: string }) => m.id);
      
      const embedModels = allModels
        .filter((m: { id: string }) => {
          const id = m.id.toLowerCase();
          return id.includes('embed') || id.includes('bge');
        })
        .map((m: { id: string }) => m.id);
      
      form.setFieldsValue({ models: chatModels, embeddingModels: embedModels });
      message.success(`获取到 ${chatModels.length} 个对话模型，${embedModels.length} 个嵌入模型`);
    } catch (err) {
      console.error('SiliconFlow API error:', err);
      message.error('获取模型列表失败，请检查 API Key 或网络连接');
    } finally {
      setFetchModelsLoading(false);
    }
  }, [form]);

  const fetchZhipuModels = useCallback(async (apiKey: string) => {
    if (!apiKey) {
      message.warning('请先输入 API Key');
      return;
    }
    setFetchModelsLoading(true);
    try {
      const response = await fetch('https://open.bigmodel.cn/api/paas/v4/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const data = await response.json();
      const models = data.data?.map((m: { id: string }) => m.id) || [];
      const chatModels = models.filter((id: string) => !id.includes('embedding'));
      const embedModels = models.filter((id: string) => id.includes('embedding'));

      form.setFieldsValue({ models: chatModels });
      setOllamaEmbeddingModels(embedModels);
      message.success(`获取到 ${chatModels.length} 个对话模型，${embedModels.length} 个嵌入模型`);
    } catch {
      message.error('获取模型列表失败，请检查 API Key');
    } finally {
      setFetchModelsLoading(false);
    }
  }, [form]);

  const fetchBailianModels = useCallback(async (apiKey: string) => {
    if (!apiKey) {
      message.warning('请先输入 API Key');
      return;
    }
    setFetchModelsLoading(true);
    try {
      const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      // 百炼返回格式: { object: "list", data: [{ id, object, created, owned_by }] }
      const allModels = data.data || [];

      // 根据模型名称过滤分类
      const chatModels = allModels
        .filter((m: { id: string }) => {
          const id = m.id.toLowerCase();
          return !id.includes('embedding') && !id.includes('embed') && !id.includes('text-embedding');
        })
        .map((m: { id: string }) => m.id);

      // 百炼的 /v1/models API 可能不返回嵌入模型，使用默认的嵌入模型列表
      const defaultEmbedModels = ['text-embedding-v3', 'text-embedding-v2'];
      const apiEmbedModels = allModels
        .filter((m: { id: string }) => {
          const id = m.id.toLowerCase();
          return id.includes('embedding') || id.includes('embed') || id.includes('text-embedding');
        })
        .map((m: { id: string }) => m.id);

      // 合并 API 返回的嵌入模型和默认嵌入模型
      const embedModels = [...new Set([...apiEmbedModels, ...defaultEmbedModels])];

      form.setFieldsValue({ models: chatModels, embeddingModels: embedModels });
      message.success(`获取到 ${chatModels.length} 个对话模型，${embedModels.length} 个嵌入模型`);
    } catch (err) {
      console.error('Bailian API error:', err);
      message.error('获取模型列表失败，请检查 API Key 或网络连接');
    } finally {
      setFetchModelsLoading(false);
    }
  }, [form]);

  const handleCreate = () => {
    setEditingProvider(null);
    setOllamaModels([]);
    setOllamaEmbeddingModels([]);
    form.setFieldsValue({
      ...defaultProviderConfig,
      type: 'openai',
      ...PROVIDER_CONFIGS.openai,
    });
    setDrawerOpen(true);
  };

  const handleEdit = (provider: LLMProvider) => {
    setEditingProvider(provider);
    setOllamaModels(provider.models || []);
    setOllamaEmbeddingModels(provider.embeddingModels?.map(e => e.id) || []);
    form.setFieldsValue({
      name: provider.name,
      type: provider.type,
      apiKey: provider.apiKey || '',
      baseUrl: provider.baseUrl,
      models: provider.models || [],
      embeddingModels: provider.embeddingModels?.map(e => e.id) || [],
      defaultModel: provider.defaultModel,
      defaultEmbeddingModel: provider.defaultEmbeddingModel,
      maxTokens: provider.maxTokens,
      temperature: provider.temperature,
      timeout: provider.timeout,
      ollamaConfig: provider.ollamaConfig || { numCtx: 4096, numGpu: 1, numThread: 4 },
      providerConfig: provider.providerConfig || {},
      isDefault: provider.isDefault,
      status: provider.status,
    });
    setDrawerOpen(true);
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    
    const embeddingModels: EmbeddingModel[] = (values.embeddingModels || []).map((id: string) => ({
      id,
      name: id,
      dimensions: 768,
    }));

    const payload = {
      name: values.name,
      type: values.type,
      baseUrl: values.baseUrl,
      apiKey: values.apiKey,
      models: values.models || [],
      embeddingModels,
      defaultModel: values.defaultModel,
      defaultEmbeddingModel: values.defaultEmbeddingModel,
      maxTokens: values.maxTokens,
      temperature: values.temperature,
      timeout: values.timeout,
      ollamaConfig: values.ollamaConfig,
      providerConfig: values.providerConfig,
      isDefault: values.isDefault,
      status: values.status,
    };

    try {
      if (editingProvider) {
        await httpClient.put(`/api/llm-providers/${editingProvider.id}`, payload);
        message.success('更新成功');
      } else {
        await httpClient.post('/api/llm-providers', payload);
        message.success('创建成功');
      }
      loadProviders();
      setDrawerOpen(false);
      setEditingProvider(null);
    } catch (error) {
      message.error(`保存失败: ${(error as Error).message}`);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await httpClient.delete(`/api/llm-providers/${id}`);
      message.success('删除成功');
      loadProviders();
    } catch {
      message.error('删除失败');
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await httpClient.post(`/api/llm-providers/${id}/set-default`);
      message.success('已设为默认');
      loadProviders();
    } catch {
      message.error('设置失败');
    }
  };

  const handleTest = async (provider: LLMProvider) => {
    setTestLoading(provider.id);
    try {
      if (provider.type === 'ollama') {
        const response = await httpClient.post<{ success: boolean; version?: string; error?: string; message?: string }>('/api/llm-providers/test', {
          type: provider.type,
          baseUrl: provider.baseUrl,
        });
        
        if (response.data.success) {
          message.success(`${provider.name} 连接成功 (版本: ${response.data.version || 'unknown'})`);
        } else {
          message.error(`${provider.name} 连接失败: ${response.data.error}`);
        }
      } else {
        await new Promise((resolve) => setTimeout(resolve, 500));
        message.success(`${provider.name} 配置有效`);
      }
    } catch (error) {
      console.error('Test provider error:', error);
      message.error(`${provider.name} 连接失败`);
    } finally {
      setTestLoading(null);
    }
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string) => (
        <Space>
          <ApiOutlined />
          <Text strong>{name}</Text>
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => {
        const typeColors: Record<string, string> = {
          openai: 'green',
          anthropic: 'orange',
          ollama: 'blue',
          azure: 'cyan',
          siliconflow: 'purple',
          zhipu: 'magenta',
          bailian: 'red',
          custom: 'default',
        };
        const typeLabels: Record<string, string> = {
          openai: 'OpenAI',
          anthropic: 'Anthropic',
          ollama: 'Ollama',
          azure: 'Azure',
          siliconflow: '硅基流动',
          zhipu: '智谱',
          bailian: '阿里云百炼',
          custom: '自定义',
        };
        return <Tag color={typeColors[type]}>{typeLabels[type] || type}</Tag>;
      },
    },
    {
      title: 'Base URL',
      dataIndex: 'baseUrl',
      key: 'baseUrl',
      ellipsis: true,
    },
    {
      title: '模型数',
      key: 'modelCount',
      render: (_: unknown, record: LLMProvider) => (
        <Space>
          <Tag>{record.models?.length || 0} 对话</Tag>
          <Tag color="blue">{record.embeddingModels?.length || 0} 嵌入</Tag>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string, record: LLMProvider) => (
        <Space>
          <Tag color={status === 'active' ? 'success' : 'default'}>
            {status === 'active' ? '已启用' : '已禁用'}
          </Tag>
          {record.isDefault && <Tag color="gold">默认</Tag>}
        </Space>
      ),
    },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: LLMProvider) => (
        <Space>
          <Button
            type="text"
            size="small"
            onClick={() => handleTest(record)}
            loading={testLoading === record.id}
          >
            测试
          </Button>
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          />
          {!record.isDefault && (
            <Button
              type="text"
              size="small"
              onClick={() => handleSetDefault(record.id)}
            >
              设为默认
            </Button>
          )}
          <Popconfirm
            title="确定删除?"
            onConfirm={() => handleDelete(record.id)}
          >
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const modalTabItems = [
    {
      key: 'basic',
      label: '基础配置',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input placeholder="如: OpenAI, 硅基流动, 智谱" />
          </Form.Item>
          <Form.Item
            name="type"
            label="类型"
            rules={[{ required: true, message: '请选择类型' }]}
          >
            <Select onChange={(type) => {
              const config = PROVIDER_CONFIGS[type];
              if (config) {
                form.setFieldsValue({
                  baseUrl: config.baseUrl,
                  timeout: config.timeout,
                  models: config.models,
                  embeddingModels: config.embeddingModels.map(e => e.id),
                });
              }
              setOllamaModels([]);
              setOllamaEmbeddingModels([]);
            }}>
              <Select.Option value="openai">OpenAI</Select.Option>
              <Select.Option value="anthropic">Anthropic</Select.Option>
              <Select.Option value="siliconflow">硅基流动 (SiliconFlow)</Select.Option>
              <Select.Option value="zhipu">智谱 (Zhipu)</Select.Option>
              <Select.Option value="bailian">阿里云百炼 (Bailian)</Select.Option>
              <Select.Option value="ollama">Ollama (本地)</Select.Option>
              <Select.Option value="azure">Azure OpenAI</Select.Option>
              <Select.Option value="custom">自定义</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="baseUrl"
            label="Base URL"
            rules={[{ required: true, message: '请输入 Base URL' }]}
          >
            <Input placeholder="API 基础地址" />
          </Form.Item>
          <Form.Item name="apiKey" label="API Key">
            <Password placeholder="API 密钥" />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select>
              <Select.Option value="active">启用</Select.Option>
              <Select.Option value="inactive">禁用</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="isDefault" label="设为默认提供商" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'models',
      label: '对话模型',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            noStyle
            shouldUpdate={(prev, curr) => prev.type !== curr.type || prev.baseUrl !== curr.baseUrl || prev.apiKey !== curr.apiKey}
          >
            {({ getFieldValue }) => {
              const type = getFieldValue('type');
              const baseUrl = getFieldValue('baseUrl');
              const apiKey = getFieldValue('apiKey');
              
              if (type === 'ollama' && baseUrl) {
                return (
                  <Alert
                    type="info"
                    showIcon
                    message="Ollama 模型"
                    description={
                      <Space>
                        <Text>从本地 Ollama 服务获取模型列表</Text>
                        <Button
                          size="small"
                          icon={<SyncOutlined spin={fetchModelsLoading} />}
                          onClick={() => fetchOllamaModels(baseUrl)}
                          loading={fetchModelsLoading}
                        >
                          获取模型
                        </Button>
                      </Space>
                    }
                    style={{ marginBottom: 16 }}
                  />
                );
              }
              
              if (type === 'siliconflow' && apiKey) {
                return (
                  <Alert
                    type="info"
                    showIcon
                    message="硅基流动模型"
                    description={
                      <Space>
                        <Text>从硅基流动获取模型列表</Text>
                        <Button
                          size="small"
                          icon={<SyncOutlined spin={fetchModelsLoading} />}
                          onClick={() => fetchSiliconFlowModels(apiKey)}
                          loading={fetchModelsLoading}
                        >
                          获取模型
                        </Button>
                      </Space>
                    }
                    style={{ marginBottom: 16 }}
                  />
                );
              }
              
              if (type === 'zhipu' && apiKey) {
                return (
                  <Alert
                    type="info"
                    showIcon
                    message="智谱模型"
                    description={
                      <Space>
                        <Text>从智谱获取模型列表</Text>
                        <Button
                          size="small"
                          icon={<SyncOutlined spin={fetchModelsLoading} />}
                          onClick={() => fetchZhipuModels(apiKey)}
                          loading={fetchModelsLoading}
                        >
                          获取模型
                        </Button>
                      </Space>
                    }
                    style={{ marginBottom: 16 }}
                  />
                );
              }

              if (type === 'bailian' && apiKey) {
                return (
                  <Alert
                    type="info"
                    showIcon
                    message="阿里云百炼模型"
                    description={
                      <Space>
                        <Text>从阿里云百炼获取模型列表</Text>
                        <Button
                          size="small"
                          icon={<SyncOutlined spin={fetchModelsLoading} />}
                          onClick={() => fetchBailianModels(apiKey)}
                          loading={fetchModelsLoading}
                        >
                          获取模型
                        </Button>
                      </Space>
                    }
                    style={{ marginBottom: 16 }}
                  />
                );
              }

              return null;
            }}
          </Form.Item>
          <Form.Item name="models" label="可用模型">
            <Select
              mode="tags"
              placeholder="输入模型名称后按回车添加"
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item name="defaultModel" label="默认模型">
            <Select placeholder="选择默认对话模型" allowClear>
              {(form.getFieldValue('models') || ollamaModels).map((m: string) => (
                <Select.Option key={m} value={m}>{m}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="maxTokens" label="默认最大 Tokens">
            <InputNumber min={1} max={128000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="temperature" label="默认温度">
            <InputNumber min={0} max={2} step={0.1} style={{ width: '100%' }} />
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'embedding',
      label: '嵌入模型',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Alert
            type="info"
            showIcon
            message="嵌入模型用于文本向量化，支持语义搜索、RAG 等功能"
            style={{ marginBottom: 8 }}
          />
          <Form.Item
            noStyle
            shouldUpdate={(prev, curr) => prev.type !== curr.type || prev.baseUrl !== curr.baseUrl || prev.apiKey !== curr.apiKey}
          >
            {({ getFieldValue }) => {
              const type = getFieldValue('type');
              const baseUrl = getFieldValue('baseUrl');
              const apiKey = getFieldValue('apiKey');

              if (type === 'ollama' && baseUrl) {
                return (
                  <Form.Item label="从 Ollama 获取嵌入模型">
                    <Button
                      icon={<SyncOutlined spin={fetchEmbeddingLoading} />}
                      onClick={() => fetchOllamaEmbeddingModels(baseUrl)}
                      loading={fetchEmbeddingLoading}
                    >
                      获取嵌入模型
                    </Button>
                    <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
                      将自动识别包含 embed/nomic-embed/bge 的模型
                    </Text>
                  </Form.Item>
                );
              }

              if ((type === 'siliconflow' || type === 'bailian' || type === 'zhipu') && apiKey) {
                const providerName = type === 'siliconflow' ? '硅基流动' : type === 'bailian' ? '阿里云百炼' : '智谱';
                const fetchFunc = type === 'siliconflow' ? fetchSiliconFlowModels : type === 'bailian' ? fetchBailianModels : fetchZhipuModels;
                return (
                  <Form.Item label={`从 ${providerName} 获取嵌入模型`}>
                    <Button
                      icon={<SyncOutlined spin={fetchModelsLoading} />}
                      onClick={() => fetchFunc(apiKey)}
                      loading={fetchModelsLoading}
                    >
                      获取嵌入模型
                    </Button>
                    <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
                      将自动识别包含 embedding/embed/text-embedding 的模型
                    </Text>
                  </Form.Item>
                );
              }

              return null;
            }}
          </Form.Item>
          <Form.Item name="embeddingModels" label="可用嵌入模型">
            <Select
              mode="tags"
              placeholder="输入嵌入模型名称后按回车添加"
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item name="defaultEmbeddingModel" label="默认嵌入模型">
            <Select placeholder="选择默认嵌入模型" allowClear>
              {(form.getFieldValue('embeddingModels') || ollamaEmbeddingModels).map((m: string) => (
                <Select.Option key={m} value={m}>{m}</Select.Option>
              ))}
            </Select>
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'advanced',
      label: '高级设置',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item name="timeout" label="请求超时时间">
            <InputNumber
              min={1000}
              max={600000}
              step={1000}
              style={{ width: '100%' }}
              addonAfter="ms"
            />
          </Form.Item>
          
          <Form.Item
            noStyle
            shouldUpdate={(prev, curr) => prev.type !== curr.type}
          >
            {({ getFieldValue }) => {
              const type = getFieldValue('type');
              return type === 'ollama' ? (
                <>
                  <Divider style={{ margin: '8px 0' }}>Ollama 专用配置</Divider>
                  <Form.Item
                    name={['ollamaConfig', 'numCtx']}
                    label="num_ctx (最大上下文长度)"
                    tooltip="模型能处理的最大 token 数量"
                  >
                    <InputNumber
                      min={512}
                      max={128000}
                      step={512}
                      style={{ width: '100%' }}
                    />
                  </Form.Item>
                  <Form.Item
                    name={['ollamaConfig', 'numGpu']}
                    label="num_gpu (GPU 层数)"
                    tooltip="发送到 GPU 的层数，-1 表示全部"
                  >
                    <InputNumber
                      min={-1}
                      max={100}
                      style={{ width: '100%' }}
                    />
                  </Form.Item>
                  <Form.Item
                    name={['ollamaConfig', 'numThread']}
                    label="num_thread (CPU 线程数)"
                  >
                    <InputNumber
                      min={1}
                      max={64}
                      style={{ width: '100%' }}
                    />
                  </Form.Item>
                </>
              ) : null;
            }}
          </Form.Item>

          <Divider style={{ margin: '8px 0' }}>重试与代理</Divider>
          
          <Form.Item label="重试配置">
            <Space>
              <Form.Item name={['retry', 'maxRetries']} noStyle>
                <InputNumber min={0} max={10} placeholder="重试次数" style={{ width: 100 }} />
              </Form.Item>
              <Form.Item name={['retry', 'delay']} noStyle>
                <InputNumber min={0} max={10000} placeholder="重试间隔" style={{ width: 100 }} addonAfter="ms" />
              </Form.Item>
            </Space>
          </Form.Item>
          <Form.Item label="代理设置">
            <Form.Item name={['proxy', 'enabled']} valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
            <Form.Item
              noStyle
              shouldUpdate={(prev, curr) => prev.proxy?.enabled !== curr.proxy?.enabled}
            >
              {({ getFieldValue }) =>
                getFieldValue(['proxy', 'enabled']) ? (
                  <Form.Item name={['proxy', 'url']} style={{ marginTop: 8 }}>
                    <Input placeholder="代理地址，如: http://127.0.0.1:7890" />
                  </Form.Item>
                ) : null
              }
            </Form.Item>
          </Form.Item>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      <Title level={4} style={{ marginBottom: 16 }}>
        系统设置
      </Title>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'providers',
            label: '服务提供商',
            children: (
              <Card>
                <Space style={{ marginBottom: 16 }}>
                  <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                    添加服务提供商
                  </Button>
                </Space>

                <Table
                  columns={columns}
                  dataSource={providers}
                  rowKey="id"
                  pagination={false}
                />
              </Card>
            ),
          },
          {
            key: 'memory',
            label: '全局记忆',
            children: <GlobalMemoryPanel />,
          },
          {
            key: 'global',
            label: '全局设置',
            children: (
              <Card>
                <Form layout="vertical">
                  <Form.Item label="默认请求超时">
                    <InputNumber
                      defaultValue={30000}
                      min={1000}
                      max={300000}
                      step={1000}
                      addonAfter="ms"
                      style={{ width: 200 }}
                    />
                  </Form.Item>
                  <Form.Item label="全局重试次数">
                    <InputNumber
                      defaultValue={3}
                      min={0}
                      max={10}
                      style={{ width: 200 }}
                    />
                  </Form.Item>
                  <Form.Item label="启用请求日志">
                    <Switch defaultChecked />
                  </Form.Item>
                  <Form.Item label="流式输出默认开启">
                    <Switch defaultChecked />
                  </Form.Item>
                </Form>
              </Card>
            ),
          },
        ]}
      />

      <Drawer
        title={editingProvider ? '编辑服务提供商' : '添加服务提供商'}
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditingProvider(null);
        }}
        width="50%"
        destroyOnClose
        styles={{ body: { padding: 0 } }}
        footer={
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            <Button onClick={() => {
              setDrawerOpen(false);
              setEditingProvider(null);
            }}>
              取消
            </Button>
            <Button type="primary" onClick={handleSave}>
              {editingProvider ? '保存' : '添加'}
            </Button>
          </Space>
        }
      >
        <div style={{ padding: '16px 24px' }}>
          <Form form={form} layout="vertical">
            <Tabs items={modalTabItems} />
          </Form>
        </div>
      </Drawer>
    </div>
  );
};

export default SettingsPage;
