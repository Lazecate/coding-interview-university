/**
 * 用户管理页面
 */
import React, { useState } from 'react';
import {
  Table,
  Button,
  Space,
  Modal,
  Form,
  Input,
  Select,
  message,
  Popconfirm,
  Card,
  Typography,
  Tag,
  Checkbox,
} from 'antd';
import {
  EditOutlined,
  DeleteOutlined,
  KeyOutlined,
  SafetyOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { userApi } from '../api/endpoints/auth';
import type { UserBasic, ResourceType, ActionType } from '../types/user';

const { Title } = Typography;

const resourceLabels: Record<ResourceType, string> = {
  'agents': 'Agent 管理',
  'agent-detail': 'Agent 详情',
  'tools': '工具管理',
  'skills': '技能管理',
  'knowledge': '知识库',
  'settings': '服务设置',
};

const actionLabels: Record<ActionType, string> = {
  'view': '查看',
  'edit': '编辑',
  'use': '使用',
};

const UserPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const [permissionForm] = Form.useForm();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserBasic | null>(null);

  const { data: users, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => userApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => userApi.create(data),
    onSuccess: () => {
      message.success('用户创建成功');
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error: any) => {
      message.error(error.message || '创建失败');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => userApi.update(id, data),
    onSuccess: () => {
      message.success('用户更新成功');
      setEditModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error: any) => {
      message.error(error.message || '更新失败');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => userApi.delete(id),
    onSuccess: () => {
      message.success('用户删除成功');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error: any) => {
      message.error(error.message || '删除失败');
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      userApi.resetPassword(id, password),
    onSuccess: () => {
      message.success('密码重置成功');
      setPasswordModalOpen(false);
      form.resetFields();
    },
    onError: (error: any) => {
      message.error(error.message || '密码重置失败');
    },
  });

  const updatePermissionMutation = useMutation({
    mutationFn: ({ id, permissions }: { id: string; permissions: Array<{ resource: ResourceType; action: ActionType }> }) =>
      userApi.updatePermissions(id, permissions),
    onSuccess: () => {
      message.success('权限更新成功');
      setPermissionModalOpen(false);
      permissionForm.resetFields();
    },
    onError: (error: any) => {
      message.error(error.message || '权限更新失败');
    },
  });

  const handleCreate = () => {
    form.validateFields().then((values) => {
      createMutation.mutate(values);
    });
  };

  const handleEdit = () => {
    if (!selectedUser) return;
    form.validateFields().then((values) => {
      updateMutation.mutate({ id: selectedUser.id, data: values });
    });
  };

  const handleResetPassword = () => {
    if (!selectedUser) return;
    form.validateFields().then((values) => {
      resetPasswordMutation.mutate({
        id: selectedUser.id,
        password: values.newPassword,
      });
    });
  };

  const handleUpdatePermissions = () => {
    if (!selectedUser) return;
    permissionForm.validateFields().then((values) => {
      const permissionSet = new Set<string>();
      const permissions: Array<{ resource: ResourceType; action: ActionType }> = [];
      
      Object.entries(values).forEach(([key, checked]) => {
        if (checked && !permissionSet.has(key)) {
          permissionSet.add(key);
          const lastColonIndex = key.lastIndexOf(':');
          const resource = key.substring(0, lastColonIndex) as ResourceType;
          const action = key.substring(lastColonIndex + 1) as ActionType;
          permissions.push({ resource, action });
        }
      });
      
      updatePermissionMutation.mutate({ id: selectedUser.id, permissions });
    });
  };

  const openEditModal = async (user: UserBasic) => {
    setSelectedUser(user);
    form.setFieldsValue({
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      status: user.status,
    });
    setEditModalOpen(true);
  };

  const openPasswordModal = (user: UserBasic) => {
    setSelectedUser(user);
    form.resetFields();
    setPasswordModalOpen(true);
  };

  const openPermissionModal = async (user: UserBasic) => {
    setSelectedUser(user);
    const permissions = await userApi.getPermissions(user.id);
    const initialValues: Record<string, boolean> = {};
    permissions.forEach((p) => {
      initialValues[`${p.resource}:${p.action}`] = true;
    });
    permissionForm.setFieldsValue(initialValues);
    setPermissionModalOpen(true);
  };

  const columns = [
    {
      title: '用户名',
      dataIndex: 'username',
      key: 'username',
    },
    {
      title: '显示名称',
      dataIndex: 'displayName',
      key: 'displayName',
    },
    {
      title: '邮箱',
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: '角色',
      dataIndex: 'role',
      key: 'role',
      render: (role: string) => (
        <Tag color={role === 'admin' ? 'red' : 'blue'}>
          {role === 'admin' ? '管理员' : '普通用户'}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'green' : 'default'}>
          {status === 'active' ? '正常' : '禁用'}
        </Tag>
      ),
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: UserBasic) => (
        <Space size="small">
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEditModal(record)}
          >
            编辑
          </Button>
          <Button
            type="link"
            size="small"
            icon={<KeyOutlined />}
            onClick={() => openPasswordModal(record)}
          >
            重置密码
          </Button>
          <Button
            type="link"
            size="small"
            icon={<SafetyOutlined />}
            onClick={() => openPermissionModal(record)}
            disabled={record.role === 'admin'}
          >
            权限
          </Button>
          <Popconfirm
            title="确定要删除此用户吗？"
            onConfirm={() => deleteMutation.mutate(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button
              type="link"
              size="small"
              danger
              icon={<DeleteOutlined />}
              disabled={record.role === 'admin'}
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const renderPermissionCheckboxes = () => {
    const resources: ResourceType[] = ['agents', 'agent-detail', 'tools', 'skills', 'knowledge'];
    const actions: ActionType[] = ['view', 'edit', 'use'];

    return (
      <div>
        {resources.map((resource) => (
          <div key={resource} style={{ marginBottom: 16 }}>
            <Typography.Text strong>{resourceLabels[resource]}</Typography.Text>
            <div style={{ marginTop: 8 }}>
              {actions.map((action) => {
                if (resource === 'agent-detail' && action === 'edit') return null;
                if (resource === 'agent-detail' && action === 'view') return null;
                return (
                  <Form.Item
                    key={`${resource}:${action}`}
                    name={`${resource}:${action}`}
                    valuePropName="checked"
                    noStyle
                  >
                    <Checkbox style={{ marginRight: 16 }}>
                      {actionLabels[action]}
                    </Checkbox>
                  </Form.Item>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
          <Title level={4} style={{ margin: 0 }}>
            用户管理
          </Title>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              form.resetFields();
              setCreateModalOpen(true);
            }}
          >
            创建用户
          </Button>
        </div>

        <Table
          columns={columns}
          dataSource={users?.items || []}
          rowKey="id"
          loading={isLoading}
          pagination={{
            total: users?.total || 0,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条`,
          }}
        />
      </Card>

      <Modal
        title="创建用户"
        open={createModalOpen}
        onOk={handleCreate}
        onCancel={() => setCreateModalOpen(false)}
        confirmLoading={createMutation.isPending}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input placeholder="请输入用户名" />
          </Form.Item>
          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password placeholder="请输入密码" />
          </Form.Item>
          <Form.Item name="email" label="邮箱">
            <Input placeholder="请输入邮箱" />
          </Form.Item>
          <Form.Item name="displayName" label="显示名称">
            <Input placeholder="请输入显示名称" />
          </Form.Item>
          <Form.Item name="role" label="角色" initialValue="user">
            <Select>
              <Select.Option value="user">普通用户</Select.Option>
              <Select.Option value="admin">管理员</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="编辑用户"
        open={editModalOpen}
        onOk={handleEdit}
        onCancel={() => setEditModalOpen(false)}
        confirmLoading={updateMutation.isPending}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="email" label="邮箱">
            <Input placeholder="请输入邮箱" />
          </Form.Item>
          <Form.Item name="displayName" label="显示名称">
            <Input placeholder="请输入显示名称" />
          </Form.Item>
          <Form.Item name="role" label="角色">
            <Select>
              <Select.Option value="user">普通用户</Select.Option>
              <Select.Option value="admin">管理员</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select>
              <Select.Option value="active">正常</Select.Option>
              <Select.Option value="disabled">禁用</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="重置密码"
        open={passwordModalOpen}
        onOk={handleResetPassword}
        onCancel={() => setPasswordModalOpen(false)}
        confirmLoading={resetPasswordMutation.isPending}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[{ required: true, message: '请输入新密码' }]}
          >
            <Input.Password placeholder="请输入新密码" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="确认密码"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: '请确认密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('两次输入的密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password placeholder="请再次输入新密码" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`设置权限 - ${selectedUser?.displayName || selectedUser?.username}`}
        open={permissionModalOpen}
        onOk={handleUpdatePermissions}
        onCancel={() => setPermissionModalOpen(false)}
        confirmLoading={updatePermissionMutation.isPending}
        width={600}
      >
        <Form form={permissionForm} layout="vertical">
          {renderPermissionCheckboxes()}
        </Form>
      </Modal>
    </div>
  );
};

export default UserPage;
