/**
 * ToolCall 组件
 * 工具调用展示
 */
import React from 'react';
import { Card, Tag, Space, Typography, Collapse } from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  ClockCircleOutlined,
  ToolOutlined,
} from '@ant-design/icons';

const { Text, Paragraph } = Typography;

export type ToolCallStatus = 'pending' | 'running' | 'success' | 'error';

interface ToolCallProps {
  toolId: string;
  toolName: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  status: ToolCallStatus;
  duration?: number;
  error?: string;
  className?: string;
}

const statusConfig: Record<ToolCallStatus, { color: string; icon: React.ReactNode; text: string }> = {
  pending: { color: 'default', icon: <ClockCircleOutlined />, text: '等待中' },
  running: { color: 'processing', icon: <LoadingOutlined spin />, text: '执行中' },
  success: { color: 'success', icon: <CheckCircleOutlined />, text: '成功' },
  error: { color: 'error', icon: <CloseCircleOutlined />, text: '失败' },
};

export const ToolCall: React.FC<ToolCallProps> = ({
  toolName,
  input,
  output,
  status,
  duration,
  error,
  className,
}) => {
  const config = statusConfig[status];

  const collapseItems = [
    {
      key: 'input',
      label: '输入参数',
      children: (
        <Paragraph
          style={{ margin: 0, fontFamily: 'monospace', fontSize: 12 }}
          copyable
        >
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
            {JSON.stringify(input, null, 2)}
          </pre>
        </Paragraph>
      ),
    },
  ];

  if (output) {
    collapseItems.push({
      key: 'output',
      label: '输出结果',
      children: (
        <Paragraph
          style={{ margin: 0, fontFamily: 'monospace', fontSize: 12 }}
          copyable
        >
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
            {JSON.stringify(output, null, 2)}
          </pre>
        </Paragraph>
      ),
    });
  }

  if (error) {
    collapseItems.push({
      key: 'error',
      label: '错误信息',
      children: (
        <Paragraph type="danger" style={{ margin: 0 }}>
          {error}
        </Paragraph>
      ),
    });
  }

  return (
    <Card
      className={className}
      size="small"
      title={
        <Space>
          <ToolOutlined />
          <Text strong>{toolName}</Text>
          <Tag color={config.color} icon={config.icon}>
            {config.text}
          </Tag>
        </Space>
      }
      extra={
        duration !== undefined && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {duration}ms
          </Text>
        )
      }
      style={{ marginBottom: 12 }}
    >
      <Collapse
        size="small"
        items={collapseItems}
        defaultActiveKey={status === 'error' ? ['error'] : []}
      />
    </Card>
  );
};

export default ToolCall;
