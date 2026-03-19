/**
 * Tool Detail Page
 * 工具详情页面 - 展示工具的基本信息、入参、出参等
 */
import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Descriptions,
  Tag,
  Typography,
  Space,
  Button,
  Spin,
  Alert,
  Divider,
  Table,
  Popconfirm,
  message,
} from 'antd';
import {
  ArrowLeftOutlined,
  PlayCircleOutlined,
  ToolOutlined,
  EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toolApi } from '../api';
import { useAuthStore } from '../stores/authStore';

const { Title, Text } = Typography;

const categoryColors: Record<string, string> = {
  compute: 'blue',
  data: 'green',
  system: 'orange',
  network: 'purple',
  file: 'cyan',
  custom: 'default',
};

const categoryLabels: Record<string, string> = {
  compute: '计算',
  data: '数据',
  system: '系统',
  network: '网络',
  file: '文件',
  custom: '自定义',
};

export const ToolDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission, isAdmin } = useAuthStore();

  const canEdit = isAdmin() || hasPermission('tools', 'edit');
  const canUse = isAdmin() || hasPermission('tools', 'use');

  const { data: tool, isLoading, error } = useQuery({
    queryKey: ['tool', id],
    queryFn: async () => {
      const response = await toolApi.get(id!);
      return response.data;
    },
    enabled: !!id,
  });

  const deleteMutation = useMutation({
    mutationFn: (toolId: string) => toolApi.delete(toolId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tools'] });
      message.success('删除成功');
      navigate('/tools');
    },
    onError: (error: Error) => {
      message.error(`删除失败: ${error.message}`);
    },
  });

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (error || !tool) {
    return (
      <div style={{ padding: 24 }}>
        <Alert
          type="error"
          message="工具不存在"
          description="未找到该工具，请返回工具列表"
          action={
            <Button onClick={() => navigate('/tools')}>
              返回工具列表
            </Button>
          }
        />
      </div>
    );
  }

  const config = tool.config as any;
  const inputSchema = config?.inputSchema || {};
  const outputSchema = config?.outputSchema || {};
  const execution = config?.execution || {};
  const permissions = config?.permissions || {};

  const inputProperties = Object.entries(inputSchema.properties || {}).map(([key, prop]: [string, any]) => ({
    key,
    name: key,
    type: prop.type || 'any',
    required: (inputSchema.required || []).includes(key),
    description: prop.description || '-',
    enum: prop.enum ? prop.enum.join(', ') : '-',
    default: prop.default !== undefined ? JSON.stringify(prop.default) : '-',
  }));

  const outputProperties = Object.entries(outputSchema.properties || {}).map(([key, prop]: [string, any]) => ({
    key,
    name: key,
    type: prop.type || 'any',
    description: prop.description || '-',
  }));

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/tools')}>
              返回
            </Button>
            <Title level={4} style={{ margin: 0 }}>
              <ToolOutlined style={{ marginRight: 8 }} />
              {tool.name}
            </Title>
            <Tag color="blue">v{tool.version}</Tag>
            {(tool as any).isBuiltin && <Tag color="green">内置</Tag>}
          </Space>
          <Space>
            {canUse && (
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                onClick={() => navigate(`/tools/${id}/test`)}
              >
                测试工具
              </Button>
            )}
            {!(tool as any).isBuiltin && canEdit && (
              <>
                <Button icon={<EditOutlined />}>
                  编辑
                </Button>
                <Popconfirm
                  title="确定删除?"
                  description="删除后无法恢复"
                  onConfirm={() => deleteMutation.mutate(id!)}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button danger icon={<DeleteOutlined />}>
                    删除
                  </Button>
                </Popconfirm>
              </>
            )}
          </Space>
        </div>

        <Descriptions bordered column={2} style={{ marginBottom: 24 }}>
          <Descriptions.Item label="工具ID">
            <Text copyable>{tool.id}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="名称">{tool.name}</Descriptions.Item>
          <Descriptions.Item label="版本">{tool.version}</Descriptions.Item>
          <Descriptions.Item label="类别">
            <Tag color={categoryColors[tool.category] || 'default'}>
              {categoryLabels[tool.category] || tool.category}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={tool.status === 'active' ? 'success' : 'default'}>
              {tool.status === 'active' ? '启用' : '禁用'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="执行类型">
            <Tag color={execution.type === 'builtin' ? 'green' : execution.type === 'plugin' ? 'blue' : execution.type === 'python' ? 'orange' : 'purple'}>
              {execution.type === 'builtin' ? '内置' : execution.type === 'plugin' ? '插件' : execution.type === 'python' ? 'Python' : '远程'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="入口点">{execution.entrypoint || '-'}</Descriptions.Item>
          <Descriptions.Item label="超时时间">{execution.timeout || 30} 秒</Descriptions.Item>
          <Descriptions.Item label="功能描述" span={2}>
            {tool.description || '暂无描述'}
          </Descriptions.Item>
          <Descriptions.Item label="标签" span={2}>
            {(config.tags || []).map((tag: string) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
            {(!config.tags || config.tags.length === 0) && <Text type="secondary">无标签</Text>}
          </Descriptions.Item>
        </Descriptions>

        <Divider>输入参数</Divider>
        <Table
          dataSource={inputProperties}
          pagination={false}
          size="small"
          columns={[
            { title: '参数名', dataIndex: 'name', key: 'name', render: (v, r) => (
              <Space>
                <Text code>{v}</Text>
                {r.required && <Tag color="red">必填</Tag>}
              </Space>
            )},
            { title: '类型', dataIndex: 'type', key: 'type', render: v => <Tag>{v}</Tag> },
            { title: '描述', dataIndex: 'description', key: 'description' },
            { title: '枚举值', dataIndex: 'enum', key: 'enum', width: 150 },
            { title: '默认值', dataIndex: 'default', key: 'default', width: 100 },
          ]}
          locale={{ emptyText: '无输入参数' }}
        />

        <Divider>输出参数</Divider>
        <Table
          dataSource={outputProperties}
          pagination={false}
          size="small"
          columns={[
            { title: '字段名', dataIndex: 'name', key: 'name', render: v => <Text code>{v}</Text> },
            { title: '类型', dataIndex: 'type', key: 'type', render: v => <Tag>{v}</Tag> },
            { title: '描述', dataIndex: 'description', key: 'description' },
          ]}
          locale={{ emptyText: '无输出参数定义' }}
        />

        <Divider>权限配置</Divider>
        <Descriptions bordered column={3} size="small">
          <Descriptions.Item label="网络访问">
            <Tag color={permissions.network ? 'green' : 'default'}>
              {permissions.network ? '允许' : '禁止'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="文件系统">
            {(permissions.filesystem || []).length > 0 
              ? permissions.filesystem.join(', ') 
              : '无权限'}
          </Descriptions.Item>
          <Descriptions.Item label="环境变量">
            {(permissions.envVars || []).length > 0 
              ? permissions.envVars.join(', ') 
              : '无权限'}
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </div>
  );
};

export default ToolDetailPage;
