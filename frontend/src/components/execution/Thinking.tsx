/**
 * Thinking 组件
 * 思考过程展示
 */
import React, { useState } from 'react';
import { Card, Collapse, Space, Typography, Tag, List } from 'antd';
import {
  BulbOutlined,
  CheckCircleOutlined,
  LoadingOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';

const { Text, Paragraph } = Typography;

interface ThinkingStep {
  id: string;
  content: string;
  status: 'pending' | 'running' | 'completed';
  duration?: number;
}

interface ThinkingProps {
  steps: ThinkingStep[];
  totalDuration?: number;
  collapsed?: boolean;
  className?: string;
}

export const Thinking: React.FC<ThinkingProps> = ({
  steps,
  totalDuration,
  collapsed: defaultCollapsed = true,
  className,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const isRunning = steps.some((s) => s.status === 'running');

  const collapseItems = [
    {
      key: 'steps',
      label: (
        <Space>
          <BulbOutlined />
          <Text>思考过程</Text>
          <Tag color={isRunning ? 'processing' : 'default'}>
            {completedCount}/{steps.length}
          </Tag>
          {totalDuration !== undefined && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {totalDuration}ms
            </Text>
          )}
        </Space>
      ),
      children: (
        <List
          size="small"
          dataSource={steps}
          renderItem={(step) => {
            const stepIcon =
              step.status === 'completed' ? (
                <CheckCircleOutlined style={{ color: '#52C41A' }} />
              ) : step.status === 'running' ? (
                <LoadingOutlined spin style={{ color: '#1677FF' }} />
              ) : (
                <ClockCircleOutlined style={{ color: '#999' }} />
              );

            return (
              <List.Item>
                <Space style={{ width: '100%' }}>
                  {stepIcon}
                  <Paragraph style={{ margin: 0, flex: 1 }}>
                    {step.content}
                  </Paragraph>
                  {step.duration !== undefined && (
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {step.duration}ms
                    </Text>
                  )}
                </Space>
              </List.Item>
            );
          }}
        />
      ),
    },
  ];

  return (
    <Card className={className} size="small" style={{ marginBottom: 12 }}>
      <Collapse
        size="small"
        items={collapseItems}
        activeKey={collapsed ? [] : ['steps']}
        onChange={() => setCollapsed(!collapsed)}
      />
    </Card>
  );
};

export default Thinking;
