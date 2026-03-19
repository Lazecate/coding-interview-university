/**
 * Tool 管理页面
 * 展示已注册的工具列表，通过 Tool Creator Agent 创建新工具
 */
import React from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  Typography,
  Empty,
  Tooltip,
  Popconfirm,
  message,
} from 'antd';
import {
  ToolOutlined,
  RobotOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toolApi } from '../api';
import { useAuthStore } from '../stores/authStore';
import type { Tool } from '../types';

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

const ToolPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission, isAdmin } = useAuthStore();

  const canEdit = isAdmin() || hasPermission('tools', 'edit');
  const canUse = isAdmin() || hasPermission('tools', 'use');

  const { data: tools, isLoading } = useQuery({
    queryKey: ['tools'],
    queryFn: async () => {
      const response = await toolApi.list();
      return response.data.items;
    },
    refetchOnMount: 'always',
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => toolApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tools'] });
      message.success('删除成功');
    },
    onError: (error: Error) => {
      message.error(`删除失败: ${error.message}`);
    },
  });

  const columns = [
    {
      title: '工具名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: Tool) => (
        <Space>
          <ToolOutlined style={{ color: '#1677FF' }} />
          <Text strong>{name}</Text>
          <Tag color="blue">{record.version}</Tag>
          {(record as any).isBuiltin && <Tag color="green">内置</Tag>}
        </Space>
      ),
    },
    {
      title: '类别',
      dataIndex: 'category',
      key: 'category',
      render: (category: string) => (
        <Tag color={categoryColors[category] || 'default'}>
          {categoryLabels[category] || category}
        </Tag>
      ),
    },
    {
      title: '功能描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (desc: string) => (
        <Tooltip title={desc}>
          <Text type="secondary">{desc || '暂无描述'}</Text>
        </Tooltip>
      ),
    },
    {
      title: '执行类型',
      key: 'executionType',
      render: (_: unknown, record: Tool) => {
        const config = record.config as any;
        const type = config?.execution?.type || 'unknown';
        const typeColors: Record<string, string> = {
          builtin: 'green',
          plugin: 'blue',
          python: 'orange',
          remote: 'purple',
        };
        const typeLabels: Record<string, string> = {
          builtin: '内置',
          plugin: '插件',
          python: 'Python',
          remote: '远程',
        };
        return (
          <Tag color={typeColors[type] || 'default'}>
            {typeLabels[type] || type}
          </Tag>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'success' : 'default'}>
          {status === 'active' ? '启用' : '禁用'}
        </Tag>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Tool) => (
        <Space>
          <Button
            type="text"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/tools/${record.id}`)}
          >
            详情
          </Button>
          {canUse && (
            <Button
              type="text"
              size="small"
              icon={<PlayCircleOutlined />}
              onClick={() => navigate(`/tools/${record.id}/test`)}
            >
              测试
            </Button>
          )}
          {!(record as any).isBuiltin && canEdit && (
            <Popconfirm
              title="确定删除?"
              description="删除后无法恢复"
              onConfirm={() => deleteMutation.mutate(record.id)}
              okText="确定"
              cancelText="取消"
            >
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined />}
              >
                删除
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Title level={4} style={{ margin: 0 }}>
            <ToolOutlined style={{ marginRight: 8 }} />
            工具管理
          </Title>
          <Button
            type="primary"
            icon={<RobotOutlined />}
            onClick={() => navigate('/tools/creator')}
          >
            创建新工具
          </Button>
        </div>

        <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
          系统已注册的工具列表。如需创建新工具，请使用工具创建助手。
        </Text>

        <Table
          columns={columns}
          dataSource={tools}
          rowKey="id"
          loading={isLoading}
          locale={{
            emptyText: (
              <Empty
                description="暂无工具"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              >
                <Button
                  type="primary"
                  icon={<RobotOutlined />}
                  onClick={() => navigate('/tools/creator')}
                >
                  创建第一个工具
                </Button>
              </Empty>
            ),
          }}
        />
      </Card>
    </div>
  );
};

export default ToolPage;
