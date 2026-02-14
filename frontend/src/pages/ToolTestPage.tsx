/**
 * Tool Test Page
 * 工具测试页面 - 根据入参定义生成输入UI，执行工具并显示结果
 */
import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Form,
  Input,
  Select,
  InputNumber,
  Switch,
  Button,
  Space,
  Typography,
  Spin,
  Alert,
  Divider,
  message,
  Result,
} from 'antd';
import {
  ArrowLeftOutlined,
  PlayCircleOutlined,
  ToolOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toolApi } from '../api';
import httpClient from '../api/client';

const { Title, Text } = Typography;
const { TextArea } = Input;

export const ToolTestPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: tool, isLoading } = useQuery({
    queryKey: ['tool', id],
    queryFn: async () => {
      const response = await toolApi.get(id!);
      return response.data;
    },
    enabled: !!id,
  });

  const executeMutation = useMutation({
    mutationFn: async (input: Record<string, any>) => {
      const response = await httpClient.post(`/api/tools/${id}/execute`, { input });
      return response.data;
    },
    onSuccess: (data) => {
      setResult(data);
      setError(null);
      message.success('执行成功');
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || err.message || '执行失败');
      setResult(null);
    },
  });

  const inputSchema = useMemo(() => {
    const config = tool?.config as any;
    return config?.inputSchema || {};
  }, [tool]);

  const renderFormItem = (name: string, prop: any) => {
    const type = prop.type || 'string';
    const description = prop.description || '';
    const enumValues = prop.enum || [];

    switch (type) {
      case 'string':
        if (enumValues.length > 0) {
          return (
            <Select placeholder={`请选择${description || name}`}>
              {enumValues.map((v: string) => (
                <Select.Option key={v} value={v}>{v}</Select.Option>
              ))}
            </Select>
          );
        }
        if (description.length > 50 || name.includes('content') || name.includes('text')) {
          return <TextArea rows={4} placeholder={`请输入${description || name}`} />;
        }
        return <Input placeholder={`请输入${description || name}`} />;

      case 'number':
      case 'integer':
        return (
          <InputNumber
            style={{ width: '100%' }}
            placeholder={`请输入${description || name}`}
            min={prop.minimum}
            max={prop.maximum}
            step={type === 'integer' ? 1 : 0.1}
          />
        );

      case 'boolean':
        return <Switch checkedChildren="是" unCheckedChildren="否" />;

      case 'array':
        return (
          <TextArea
            rows={3}
            placeholder="请输入 JSON 数组，如: [1, 2, 3]"
          />
        );

      case 'object':
        return (
          <TextArea
            rows={4}
            placeholder="请输入 JSON 对象，如: { &quot;key&quot;: &quot;value&quot; }"
          />
        );

      default:
        return <Input placeholder={`请输入${description || name}`} />;
    }
  };

  const handleExecute = async () => {
    try {
      const values = await form.validateFields();
      
      const processedValues: Record<string, any> = {};
      const properties = inputSchema.properties || {};
      
      for (const [key, value] of Object.entries(values)) {
        const prop = properties[key] || {};
        if (prop.type === 'array' || prop.type === 'object') {
          try {
            processedValues[key] = JSON.parse(value as string);
          } catch {
            processedValues[key] = value;
          }
        } else {
          processedValues[key] = value;
        }
      }

      executeMutation.mutate(processedValues);
    } catch (err) {
      message.error('请填写必填参数');
    }
  };

  const handleReset = () => {
    form.resetFields();
    setResult(null);
    setError(null);
  };

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!tool) {
    return (
      <div style={{ padding: 24 }}>
        <Result
          status="404"
          title="工具不存在"
          subTitle="未找到该工具"
          extra={<Button type="primary" onClick={() => navigate('/tools')}>返回工具列表</Button>}
        />
      </div>
    );
  }

  const properties = inputSchema.properties || {};
  const required = inputSchema.required || [];

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/tools/${id}`)}>
              返回详情
            </Button>
            <Title level={4} style={{ margin: 0 }}>
              <ToolOutlined style={{ marginRight: 8 }} />
              测试 {tool.name}
            </Title>
          </Space>
          <Button icon={<InfoCircleOutlined />} onClick={() => navigate(`/tools/${id}`)}>
            查看详情
          </Button>
        </div>

        <Alert
          type="info"
          message={tool.description || '暂无描述'}
          style={{ marginBottom: 24 }}
        />

        <Form
          form={form}
          layout="vertical"
          initialValues={Object.entries(properties).reduce((acc, [key, prop]: [string, any]) => {
            if (prop.default !== undefined) {
              if (prop.type === 'array' || prop.type === 'object') {
                acc[key] = JSON.stringify(prop.default, null, 2);
              } else {
                acc[key] = prop.default;
              }
            }
            return acc;
          }, {} as Record<string, any>)}
        >
          {Object.entries(properties).map(([key, prop]: [string, any]) => (
            <Form.Item
              key={key}
              name={key}
              label={
                <Space>
                  <Text strong>{key}</Text>
                  {required.includes(key) && <Text type="danger">*</Text>}
                  <Text type="secondary" style={{ fontWeight: 'normal' }}>
                    ({prop.type || 'any'})
                  </Text>
                </Space>
              }
              help={prop.description}
              rules={required.includes(key) ? [{ required: true, message: '此参数为必填' }] : undefined}
              valuePropName={prop.type === 'boolean' ? 'checked' : 'value'}
            >
              {renderFormItem(key, prop)}
            </Form.Item>
          ))}

          {Object.keys(properties).length === 0 && (
            <Alert type="warning" message="此工具没有定义输入参数" />
          )}

          <Divider />

          <Space>
            <Button
              type="primary"
              icon={<PlayCircleOutlined />}
              onClick={handleExecute}
              loading={executeMutation.isPending}
            >
              执行工具
            </Button>
            <Button onClick={handleReset}>
              重置
            </Button>
          </Space>
        </Form>

        {(result || error) && (
          <>
            <Divider>执行结果</Divider>
            
            {error && (
              <Alert
                type="error"
                message="执行失败"
                description={error}
                style={{ marginBottom: 16 }}
              />
            )}

            {result && (
              <Card size="small" title="返回数据" style={{ background: '#fafafa' }}>
                <pre style={{ 
                  margin: 0, 
                  padding: 16, 
                  background: '#1e1e1e', 
                  color: '#d4d4d4',
                  borderRadius: 8,
                  overflow: 'auto',
                  maxHeight: 400,
                }}>
                  {JSON.stringify(result, null, 2)}
                </pre>
              </Card>
            )}
          </>
        )}
      </Card>
    </div>
  );
};

export default ToolTestPage;
