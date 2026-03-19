/**
 * 知识库管理页面
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  Modal,
  Form,
  Input,
  Upload,
  message,
  Popconfirm,
  Typography,
  Drawer,
  List,
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
  UploadOutlined,
  SearchOutlined,
  DatabaseOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { knowledgeApi } from '../api/endpoints/knowledge';
import { useAuthStore } from '../stores/authStore';
import type { KnowledgeBase, KnowledgeDocument, SearchResult } from '../api/endpoints/knowledge';

const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

const STATUS_COLORS: Record<string, string> = {
  pending: 'default',
  processing: 'processing',
  ready: 'success',
  failed: 'error',
};

const STATUS_LABELS: Record<string, string> = {
  pending: '待处理',
  processing: '处理中',
  ready: '就绪',
  failed: '失败',
};

const KnowledgePage: React.FC = () => {
  const { hasPermission, isAdmin } = useAuthStore();
  const canEdit = isAdmin() || hasPermission('knowledge', 'edit');
  
  const [bases, setBases] = useState<KnowledgeBase[]>([]);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailBase, setDetailBase] = useState<KnowledgeBase | null>(null);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [form] = Form.useForm();

  const loadBases = useCallback(async () => {
    setLoading(true);
    try {
      const data = await knowledgeApi.listBases();
      setBases(data);
    } catch {
      message.error('加载知识库失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadBases(); }, [loadBases]);

  const loadDocuments = useCallback(async (kbId: string) => {
    try {
      const data = await knowledgeApi.listDocuments(kbId);
      setDocuments(data);
    } catch {
      message.error('加载文档列表失败');
    }
  }, []);

  // 文档状态轮询：有 pending/processing 的文档时自动刷新
  useEffect(() => {
    const hasProcessing = documents.some(
      (d) => d.status === 'pending' || d.status === 'processing',
    );
    if (!hasProcessing || !detailBase) return;

    const timer = setInterval(() => {
      loadDocuments(detailBase.id);
    }, 3000);

    return () => clearInterval(timer);
  }, [documents, detailBase, loadDocuments]);

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      await knowledgeApi.createBase(values);
      message.success('知识库创建成功');
      setCreateOpen(false);
      form.resetFields();
      loadBases();
    } catch { /* validation */ }
  };

  const handleDelete = async (id: string) => {
    try {
      await knowledgeApi.deleteBase(id);
      message.success('删除成功');
      loadBases();
    } catch {
      message.error('删除失败');
    }
  };

  const handleOpenDetail = (base: KnowledgeBase) => {
    setDetailBase(base);
    setDocuments([]);
    setSearchResults([]);
    setSearchQuery('');
    loadDocuments(base.id);
  };

  const handleUpload = async (file: File, kbId: string) => {
    try {
      await knowledgeApi.uploadDocument(kbId, file);
      message.success(`${file.name} 上传成功，正在处理...`);
      if (detailBase?.id === kbId) {
        loadDocuments(kbId);
      }
      loadBases();
    } catch {
      message.error('上传失败');
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!detailBase) return;
    try {
      await knowledgeApi.deleteDocument(detailBase.id, docId);
      message.success('文档已删除');
      loadDocuments(detailBase.id);
    } catch {
      message.error('删除失败');
    }
  };

  const handleSearch = async () => {
    if (!detailBase || !searchQuery.trim()) return;
    setSearching(true);
    try {
      const data = await knowledgeApi.search(detailBase.id, searchQuery);
      setSearchResults(data.results || []);
    } catch {
      message.error('检索失败');
    } finally {
      setSearching(false);
    }
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: '文档数',
      key: 'docCount',
      width: 80,
      render: (_: unknown, record: KnowledgeBase) => record.documents?.length || 0,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (status: string) => <Tag color={status === 'active' ? 'green' : 'default'}>{status}</Tag>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      render: (_: unknown, record: KnowledgeBase) => (
        <Space>
          {canEdit && (
            <>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={() => handleOpenDetail(record)}
              />
              <Popconfirm title="确定删除？会同时删除所有文档和向量数据" onConfirm={() => handleDelete(record.id)}>
                <Button type="text" size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          )}
        </Space>
      ),
    },
  ];

  const docColumns = [
    {
      title: '文件名',
      dataIndex: 'filename',
      key: 'filename',
      render: (name: string) => <Space><FileTextOutlined />{name}</Space>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={STATUS_COLORS[status]}>{STATUS_LABELS[status] || status}</Tag>
      ),
    },
    {
      title: '分块数',
      dataIndex: 'chunkCount',
      key: 'chunkCount',
      width: 80,
    },
    {
      title: '大小',
      dataIndex: 'fileSize',
      key: 'fileSize',
      width: 100,
      render: (size: number) => size > 1024 * 1024
        ? `${(size / 1024 / 1024).toFixed(1)} MB`
        : `${(size / 1024).toFixed(1)} KB`,
    },
    {
      title: '操作',
      key: 'actions',
      width: 80,
      render: (_: unknown, record: KnowledgeDocument) => (
        canEdit ? (
          <Popconfirm title="确定删除？" onConfirm={() => handleDeleteDoc(record.id)}>
            <Button type="text" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        ) : null
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Title level={4} style={{ marginBottom: 16 }}>
        <DatabaseOutlined style={{ marginRight: 8 }} />
        知识库
      </Title>

      <Card>
        <Space style={{ marginBottom: 16 }}>
          {canEdit && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
              创建知识库
            </Button>
          )}
        </Space>

        <Table
          columns={columns}
          dataSource={bases}
          rowKey="id"
          loading={loading}
          pagination={false}
        />
      </Card>

      {/* 创建知识库 */}
      <Modal
        title="创建知识库"
        open={createOpen}
        onOk={handleCreate}
        onCancel={() => { setCreateOpen(false); form.resetFields(); }}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input placeholder="如：产品文档、技术规范" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <TextArea rows={3} placeholder="知识库的用途说明" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 知识库详情 */}
      <Drawer
        title={detailBase?.name || '知识库详情'}
        open={!!detailBase}
        onClose={() => setDetailBase(null)}
        width={720}
      >
        {detailBase && (
          <Space direction="vertical" style={{ width: '100%' }} size="large">
            {/* 文档管理 */}
            <Card
              title="文档"
              size="small"
              extra={
                canEdit && (
                  <Upload
                    beforeUpload={(file) => { handleUpload(file, detailBase.id); return false; }}
                    showUploadList={false}
                    accept=".txt,.md,.csv,.json,.pdf,.docx"
                  >
                    <Button icon={<UploadOutlined />} size="small">上传文档</Button>
                  </Upload>
                )
              }
            >
              <Table
                columns={docColumns}
                dataSource={documents}
                rowKey="id"
                pagination={false}
                size="small"
              />
            </Card>

            {/* 检索测试 */}
            <Card title="检索测试" size="small">
              <Space.Compact style={{ width: '100%', marginBottom: 16 }}>
                <Input
                  placeholder="输入检索关键词或问题"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onPressEnter={handleSearch}
                />
                <Button
                  type="primary"
                  icon={<SearchOutlined />}
                  loading={searching}
                  onClick={handleSearch}
                >
                  检索
                </Button>
              </Space.Compact>

              {searchResults.length > 0 && (
                <List
                  size="small"
                  dataSource={searchResults}
                  renderItem={(item, index) => (
                    <List.Item>
                      <List.Item.Meta
                        title={
                          <Space>
                            <Tag>#{index + 1}</Tag>
                            <Text type="secondary">{(item.metadata?.filename as string) || '未知来源'}</Text>
                            <Tag color="blue">相似度: {(item.similarity * 100).toFixed(1)}%</Tag>
                          </Space>
                        }
                        description={
                          <Paragraph
                            ellipsis={{ rows: 3, expandable: true }}
                            style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}
                          >
                            {item.content}
                          </Paragraph>
                        }
                      />
                    </List.Item>
                  )}
                />
              )}
            </Card>
          </Space>
        )}
      </Drawer>
    </div>
  );
};

export default KnowledgePage;
