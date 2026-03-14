/**
 * 全局记忆管理面板
 * 用于管理组织规则、品牌资产等始终注入 Agent context 的内容
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  Switch,
  Drawer,
  Form,
  Input,
  Select,
  message,
  Popconfirm,
  Typography,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { globalMemoryApi } from '../../api/endpoints/globalMemory';
import type { GlobalMemory, CreateGlobalMemoryInput, UpdateGlobalMemoryInput } from '../../api/endpoints/globalMemory';

const { TextArea } = Input;
const { Text } = Typography;

const CATEGORY_OPTIONS = [
  { label: '规则', value: 'rules' },
  { label: '品牌资产', value: 'brand' },
  { label: '组织信息', value: 'organization' },
  { label: '自定义', value: 'custom' },
];

const CATEGORY_COLORS: Record<string, string> = {
  rules: 'red',
  brand: 'blue',
  organization: 'green',
  custom: 'default',
};

const GlobalMemoryPanel: React.FC = () => {
  const [memories, setMemories] = useState<GlobalMemory[]>([]);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<GlobalMemory | null>(null);
  const [form] = Form.useForm();

  const loadMemories = useCallback(async () => {
    setLoading(true);
    try {
      const data = await globalMemoryApi.list();
      setMemories(data);
    } catch {
      message.error('加载全局记忆失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMemories();
  }, [loadMemories]);

  const handleCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ scope: 'global', category: 'rules' });
    setDrawerOpen(true);
  };

  const handleEdit = (record: GlobalMemory) => {
    setEditing(record);
    form.setFieldsValue(record);
    setDrawerOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (editing) {
        const input: UpdateGlobalMemoryInput = { ...values };
        await globalMemoryApi.update(editing.id, input);
        message.success('更新成功');
      } else {
        const input: CreateGlobalMemoryInput = { ...values };
        await globalMemoryApi.create(input);
        message.success('创建成功');
      }
      setDrawerOpen(false);
      setEditing(null);
      loadMemories();
    } catch {
      // form validation error
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await globalMemoryApi.delete(id);
      message.success('删除成功');
      loadMemories();
    } catch {
      message.error('删除失败');
    }
  };

  const handleToggle = async (record: GlobalMemory, enabled: boolean) => {
    try {
      await globalMemoryApi.update(record.id, { enabled });
      loadMemories();
    } catch {
      message.error('更新失败');
    }
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 180,
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      width: 100,
      render: (category: string) => (
        <Tag color={CATEGORY_COLORS[category] || 'default'}>
          {CATEGORY_OPTIONS.find(o => o.value === category)?.label || category}
        </Tag>
      ),
    },
    {
      title: '范围',
      dataIndex: 'scope',
      key: 'scope',
      width: 80,
      render: (scope: string) => (
        <Tag>{scope === 'global' ? '全局' : '分组'}</Tag>
      ),
    },
    {
      title: '内容预览',
      dataIndex: 'content',
      key: 'content',
      ellipsis: true,
      render: (content: string) => (
        <Text type="secondary" ellipsis style={{ maxWidth: 300 }}>
          {content.substring(0, 100)}
        </Text>
      ),
    },
    {
      title: '启用',
      dataIndex: 'enabled',
      key: 'enabled',
      width: 70,
      render: (enabled: boolean, record: GlobalMemory) => (
        <Switch
          size="small"
          checked={enabled}
          onChange={(checked) => handleToggle(record, checked)}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_: unknown, record: GlobalMemory) => (
        <Space size="small">
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          />
          <Popconfirm
            title="确定删除？"
            onConfirm={() => handleDelete(record.id)}
          >
            <Button type="text" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const scopeValue = Form.useWatch('scope', form);

  return (
    <Card>
      <Space style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
          添加全局记忆
        </Button>
      </Space>

      <Table
        columns={columns}
        dataSource={memories}
        rowKey="id"
        loading={loading}
        pagination={false}
        size="small"
      />

      <Drawer
        title={editing ? '编辑全局记忆' : '添加全局记忆'}
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditing(null);
        }}
        width={600}
        destroyOnClose
        footer={
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            <Button onClick={() => { setDrawerOpen(false); setEditing(null); }}>
              取消
            </Button>
            <Button type="primary" onClick={handleSave}>
              {editing ? '保存' : '添加'}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input placeholder="如：品牌指南、编码规范" />
          </Form.Item>

          <Form.Item
            name="category"
            label="分类"
            rules={[{ required: true }]}
          >
            <Select options={CATEGORY_OPTIONS} />
          </Form.Item>

          <Form.Item
            name="scope"
            label="范围"
            rules={[{ required: true }]}
          >
            <Select
              options={[
                { label: '全局（所有 Agent 可见）', value: 'global' },
                { label: '分组（指定 Agent 可见）', value: 'group' },
              ]}
            />
          </Form.Item>

          {scopeValue === 'group' && (
            <Form.Item
              name="agentIds"
              label="可见的 Agent"
            >
              <Select
                mode="tags"
                placeholder="输入 Agent ID"
                tokenSeparators={[',']}
              />
            </Form.Item>
          )}

          <Form.Item
            name="content"
            label="内容（Markdown）"
            rules={[{ required: true, message: '请输入内容' }]}
          >
            <TextArea
              rows={12}
              placeholder="支持 Markdown 格式，如组织规则、品牌资产、编码规范等"
              style={{ fontFamily: 'monospace' }}
            />
          </Form.Item>
        </Form>
      </Drawer>
    </Card>
  );
};

export default GlobalMemoryPanel;
