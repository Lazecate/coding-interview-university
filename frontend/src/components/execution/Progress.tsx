/**
 * Progress 组件
 * 执行进度展示
 */
import React from 'react';
import { Progress as AntProgress, Space, Typography, Steps } from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';

const { Text } = Typography;

export type ProgressStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface StepInfo {
  id: string;
  name: string;
  status: ProgressStatus;
  message?: string;
}

interface ProgressProps {
  type?: 'line' | 'circle' | 'steps';
  value: number;
  max?: number;
  label?: string;
  status: ProgressStatus;
  steps?: StepInfo[];
  className?: string;
}

const statusConfig: Record<ProgressStatus, { status: '' | 'success' | 'exception' | 'active'; icon: React.ReactNode }> = {
  pending: { status: '', icon: <ClockCircleOutlined /> },
  running: { status: 'active', icon: <LoadingOutlined spin /> },
  completed: { status: 'success', icon: <CheckCircleOutlined /> },
  failed: { status: 'exception', icon: <CloseCircleOutlined /> },
};

export const Progress: React.FC<ProgressProps> = ({
  type = 'line',
  value,
  max = 100,
  label,
  status,
  steps,
  className,
}) => {
  const config = statusConfig[status];
  const percent = Math.min(Math.round((value / max) * 100), 100);

  if (type === 'steps' && steps) {
    const stepItems = steps.map((step) => ({
      key: step.id,
      title: step.name,
      status: (step.status === 'running' ? 'process' : step.status === 'completed' ? 'finish' : step.status === 'failed' ? 'error' : 'wait') as 'process' | 'finish' | 'error' | 'wait',
      icon: statusConfig[step.status].icon,
      description: step.message,
    }));

    return (
      <div className={className}>
        <Steps current={-1} items={stepItems} size="small" />
      </div>
    );
  }

  if (type === 'circle') {
    return (
      <div className={className} style={{ textAlign: 'center' }}>
        <AntProgress
          type="circle"
          percent={percent}
          status={config.status || undefined}
          format={(p) => (
            <Space direction="vertical" size={0}>
              <span>{p}%</span>
              {label && <Text type="secondary">{label}</Text>}
            </Space>
          )}
        />
      </div>
    );
  }

  return (
    <div className={className}>
      <Space direction="vertical" style={{ width: '100%' }}>
        {label && (
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <Text>{label}</Text>
            <Text type="secondary">{percent}%</Text>
          </Space>
        )}
        <AntProgress percent={percent} status={config.status || undefined} />
      </Space>
    </div>
  );
};

export default Progress;
