/**
 * Skill 管理页面
 * 支持完整的 Skill 配置：Schema、依赖、Workflow
 */
import React, { useState } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Drawer,
  Form,
  Input,
  Select,
  Tag,
  Popconfirm,
  message,
  Tabs,
  Typography,
  Switch,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { skillApi, toolApi } from '../api';
import { useAuthStore } from '../stores/authStore';
import { JsonEditor } from '../components/ui/JsonEditor';
import { WorkflowEditor } from '../components/workflow/WorkflowEditor';
import type {
  Skill,
  CreateSkillInput,
  UpdateSkillInput,
  Workflow,
  JSONSchema,
} from '../types';

const { TextArea } = Input;
const { Text } = Typography;

const defaultInputSchema: JSONSchema = {
  type: 'object',
  properties: {},
  required: [],
};

const defaultOutputSchema: JSONSchema = {
  type: 'object',
  properties: {
    result: {
      type: 'string',
      description: '执行结果',
    },
  },
};

const defaultWorkflow: Workflow = {
  id: 'main',
  name: '主流程',
  steps: [],
};

const SkillPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission, isAdmin } = useAuthStore();
  const canEdit = isAdmin() || hasPermission('skills', 'edit');
  
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null);
  const [form] = Form.useForm();
  const [activeTab, setActiveTab] = useState('basic');
  const [workflows, setWorkflows] = useState<Workflow[]>([defaultWorkflow]);
  const [defaultWorkflowId, setDefaultWorkflowId] = useState('main');

  const { data: skills, isLoading } = useQuery({
    queryKey: ['skills'],
    queryFn: async () => {
      const response = await skillApi.list();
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

  const { data: allSkills } = useQuery({
    queryKey: ['allSkills'],
    queryFn: async () => {
      const response = await skillApi.list();
      return response.data.items;
    },
    refetchOnMount: 'always',
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateSkillInput) => skillApi.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['skills'] });
      message.success('创建成功');
      setDrawerOpen(false);
      form.resetFields();
    },
    onError: (error: Error) => {
      message.error(`创建失败: ${error.message}`);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSkillInput }) =>
      skillApi.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['skills'] });
      message.success('更新成功');
      setDrawerOpen(false);
      setEditingSkill(null);
      form.resetFields();
    },
    onError: (error: Error) => {
      message.error(`更新失败: ${error.message}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => skillApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['skills'] });
      message.success('删除成功');
    },
    onError: (error: Error) => {
      message.error(`删除失败: ${error.message}`);
    },
  });

  const handleCreate = () => {
    setEditingSkill(null);
    form.setFieldsValue({
      name: '',
      description: '',
      version: '1.0.0',
      tags: [],
      inputSchema: defaultInputSchema,
      outputSchema: defaultOutputSchema,
      requiredTools: [],
      requiredSkills: [],
      returnDirect: false,
    });
    setWorkflows([defaultWorkflow]);
    setDefaultWorkflowId('main');
    setActiveTab('basic');
    setDrawerOpen(true);
  };

  const handleEdit = (skill: Skill) => {
    setEditingSkill(skill);
    form.setFieldsValue({
      name: skill.name,
      description: skill.description,
      version: skill.version,
      tags: skill.tags || [],
      inputSchema: skill.config?.inputSchema || defaultInputSchema,
      outputSchema: skill.config?.outputSchema || defaultOutputSchema,
      requiredTools: skill.config?.requiredTools || [],
      requiredSkills: skill.config?.requiredSkills || [],
      returnDirect: skill.config?.returnDirect || false,
    });
    setWorkflows(skill.config?.workflows || [defaultWorkflow]);
    setDefaultWorkflowId(skill.config?.defaultWorkflowId || 'main');
    setActiveTab('basic');
    setDrawerOpen(true);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    
    // 区分创建模式和编辑模式
    // 创建模式：使用默认值填充空字段
    // 编辑模式：保留原有值，不使用默认值覆盖
    
    // 先确定 inputSchema 和 outputSchema
    const inputSchema = editingSkill
      ? (values.inputSchema || editingSkill.config?.inputSchema || defaultInputSchema)
      : (values.inputSchema || defaultInputSchema);
    const outputSchema = editingSkill
      ? (values.outputSchema || editingSkill.config?.outputSchema || defaultOutputSchema)
      : (values.outputSchema || defaultOutputSchema);
    
    const input: CreateSkillInput = {
      name: values.name,
      version: values.version || '1.0.0',
      description: values.description,
      tags: values.tags,
      inputSchema,
      outputSchema,
      workflows: workflows,
      defaultWorkflowId: defaultWorkflowId,
      returnDirect: values.returnDirect || false,
      requiredTools: values.requiredTools || [],
      requiredSkills: values.requiredSkills || [],
    };

    if (editingSkill) {
      updateMutation.mutate({ id: editingSkill.id, input });
    } else {
      createMutation.mutate(input);
    }
  };

  const handleClose = () => {
    setDrawerOpen(false);
    setEditingSkill(null);
    form.resetFields();
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string) => (
        <Space>
          <ThunderboltOutlined />
          <Text strong>{name}</Text>
        </Space>
      ),
    },
    {
      title: '版本',
      dataIndex: 'version',
      key: 'version',
    },
    {
      title: '工作流数',
      key: 'workflows',
      render: (_: unknown, record: Skill) => (
        <Tag color="blue">{record.config?.workflows?.length || 0}</Tag>
      ),
    },
    {
      title: '依赖工具',
      key: 'tools',
      render: (_: unknown, record: Skill) => (
        <Text type="secondary">
          {record.config?.requiredTools?.length || 0} 个
        </Text>
      ),
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'success' : 'default'}>{status}</Tag>
      ),
    },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: Skill) => (
        <Space>
          {canEdit && (
            <>
              <Button
                type="text"
                icon={<EditOutlined />}
                onClick={() => handleEdit(record)}
              />
              <Popconfirm
                title="确定删除?"
                description="删除后无法恢复"
                onConfirm={() => deleteMutation.mutate(record.id)}
              >
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          )}
        </Space>
      ),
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
            <Input placeholder="请输入技能名称" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <TextArea rows={3} placeholder="请输入描述" />
          </Form.Item>
          <Form.Item name="version" label="版本">
            <Input placeholder="1.0.0" />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select mode="tags" placeholder="输入标签后按回车添加" />
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'schema',
      label: '输入输出 Schema',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            name="inputSchema"
            label="输入参数 Schema"
            rules={[{ required: true, message: '请定义输入参数' }]}
          >
            <JsonEditor
              height={200}
              placeholder='{&#10;  "type": "object",&#10;  "properties": {&#10;    "input": { "type": "string", "description": "输入内容" }&#10;  },&#10;  "required": []&#10;}'
            />
          </Form.Item>
          <Form.Item name="outputSchema" label="输出结果 Schema">
            <JsonEditor
              height={200}
              placeholder='{&#10;  "type": "object",&#10;  "properties": {&#10;    "result": { "type": "string", "description": "执行结果" }&#10;  }&#10;}'
            />
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'dependencies',
      label: '依赖配置',
      children: (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Form.Item
            name="requiredTools"
            label="依赖的工具"
          >
            <Select
              mode="multiple"
              placeholder="选择依赖的工具"
              options={tools?.map((t) => ({ label: t.name, value: t.id }))}
            />
          </Form.Item>
          <Form.Item
            name="requiredSkills"
            label="依赖的技能"
          >
            <Select
              mode="multiple"
              placeholder="选择依赖的技能"
              options={allSkills
                ?.filter((s: Skill) => s.id !== editingSkill?.id)
                .map((s: Skill) => ({ label: s.name, value: s.id }))}
            />
          </Form.Item>
          <Form.Item
            name="returnDirect"
            label="直接返回结果"
            valuePropName="checked"
            tooltip="开启后，Skill 执行结果将直接返回给用户，不再经过 LLM 后处理。适用于输出结果已完整的 Skill。"
          >
            <Switch checkedChildren="是" unCheckedChildren="否" />
          </Form.Item>
        </Space>
      ),
    },
    {
      key: 'workflow',
      label: '工作流编辑',
      children: (
        <WorkflowEditor
          workflows={workflows}
          onChange={setWorkflows}
          defaultWorkflowId={defaultWorkflowId}
          onDefaultChange={setDefaultWorkflowId}
          inputSchema={form.getFieldValue('inputSchema')}
          outputSchema={form.getFieldValue('outputSchema')}
        />
      ),
    },
  ];

  return (
    <Card>
      <Space style={{ marginBottom: 16 }}>
        {canEdit && (
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            创建技能
          </Button>
        )}
      </Space>

      <Table
        columns={columns}
        dataSource={skills}
        rowKey="id"
        loading={isLoading}
      />

      <Drawer
        title={
          <Space>
            <ThunderboltOutlined />
            {editingSkill ? '编辑技能' : '创建技能'}
          </Space>
        }
        open={drawerOpen}
        onClose={handleClose}
        width="50%"
        destroyOnClose
        styles={{ body: { padding: 0 } }}
        footer={
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            <Button onClick={handleClose}>取消</Button>
            <Button
              type="primary"
              onClick={handleSubmit}
              loading={createMutation.isPending || updateMutation.isPending}
            >
              {editingSkill ? '保存' : '创建'}
            </Button>
          </Space>
        }
      >
        <div style={{ padding: '16px 24px' }}>
          <Form form={form} layout="vertical">
            <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />
          </Form>
        </div>
      </Drawer>
    </Card>
  );
};

export default SkillPage;
