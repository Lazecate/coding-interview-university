/**
 * Workflow 可视化编辑器
 * 支持多工作流管理、步骤编排
 */
import React, { useState, useCallback } from 'react';
import {
  Card,
  Button,
  Space,
  Select,
  Input,
  Tag,
  Modal,
  Form,
  InputNumber,
  Typography,
  Dropdown,
  Empty,
  Divider,
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  SettingOutlined,
  DragOutlined,
  ToolOutlined,
  MessageOutlined,
  BranchesOutlined,
  SyncOutlined,
  ThunderboltOutlined,
  StarOutlined,
} from '@ant-design/icons';
import type { Workflow, Step, StepType } from '../../types';

const { Text } = Typography;

interface WorkflowEditorProps {
  workflows: Workflow[];
  onChange: (workflows: Workflow[]) => void;
  defaultWorkflowId: string;
  onDefaultChange: (id: string) => void;
}

const stepTypeConfig: Record<StepType, { icon: React.ReactNode; color: string; label: string }> = {
  tool_call: { icon: <ToolOutlined />, color: '#1677FF', label: '工具调用' },
  llm_call: { icon: <MessageOutlined />, color: '#52C41A', label: 'LLM 调用' },
  transform: { icon: <SyncOutlined />, color: '#722ED1', label: '数据转换' },
  condition: { icon: <BranchesOutlined />, color: '#FA8C16', label: '条件分支' },
  loop: { icon: <SyncOutlined spin />, color: '#13C2C2', label: '循环' },
  parallel: { icon: <ThunderboltOutlined />, color: '#EB2F96', label: '并行执行' },
};

const generateId = () => `step_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

export const WorkflowEditor: React.FC<WorkflowEditorProps> = ({
  workflows,
  onChange,
  defaultWorkflowId,
  onDefaultChange,
}) => {
  const [activeWorkflowId, setActiveWorkflowId] = useState<string>(
    workflows[0]?.id || 'main'
  );
  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [editingStep, setEditingStep] = useState<Step | null>(null);
  const [editingStepIndex, setEditingStepIndex] = useState<number>(-1);
  const [stepForm] = Form.useForm();

  const activeWorkflow = workflows.find((w) => w.id === activeWorkflowId);

  const handleAddWorkflow = useCallback(() => {
    const newWorkflow: Workflow = {
      id: `workflow_${Date.now()}`,
      name: `工作流 ${workflows.length + 1}`,
      steps: [],
    };
    onChange([...workflows, newWorkflow]);
    setActiveWorkflowId(newWorkflow.id);
  }, [workflows, onChange]);

  const handleDeleteWorkflow = useCallback(
    (id: string) => {
      if (workflows.length <= 1) {
        return;
      }
      const newWorkflows = workflows.filter((w) => w.id !== id);
      onChange(newWorkflows);
      if (activeWorkflowId === id) {
        setActiveWorkflowId(newWorkflows[0].id);
      }
      if (defaultWorkflowId === id) {
        onDefaultChange(newWorkflows[0].id);
      }
    },
    [workflows, onChange, activeWorkflowId, defaultWorkflowId, onDefaultChange]
  );

  const handleUpdateWorkflowName = useCallback(
    (id: string, name: string) => {
      const newWorkflows = workflows.map((w) =>
        w.id === id ? { ...w, name } : w
      );
      onChange(newWorkflows);
    },
    [workflows, onChange]
  );

  const handleAddStep = useCallback(
    (type: StepType) => {
      const newStep: Step = {
        id: generateId(),
        name: stepTypeConfig[type].label,
        type,
        onError: 'stop',
        maxRetries: 0,
      };

      if (type === 'tool_call') {
        newStep.toolId = '';
        newStep.parameters = {};
      } else if (type === 'llm_call') {
        newStep.prompt = '';
        newStep.modelConfig = { temperature: 0.7 };
      } else if (type === 'transform') {
        newStep.transformation = '';
      } else if (type === 'condition') {
        newStep.condition = '';
      }

      const newWorkflows = workflows.map((w) =>
        w.id === activeWorkflowId
          ? { ...w, steps: [...w.steps, newStep] }
          : w
      );
      onChange(newWorkflows);
    },
    [workflows, onChange, activeWorkflowId]
  );

  const handleEditStep = useCallback((step: Step, index: number) => {
    setEditingStep(step);
    setEditingStepIndex(index);
    stepForm.setFieldsValue(step);
    setStepModalOpen(true);
  }, []);

  const handleDeleteStep = useCallback(
    (index: number) => {
      const newWorkflows = workflows.map((w) =>
        w.id === activeWorkflowId
          ? { ...w, steps: w.steps.filter((_, i) => i !== index) }
          : w
      );
      onChange(newWorkflows);
    },
    [workflows, onChange, activeWorkflowId]
  );

  const handleSaveStep = async () => {
    const values = await stepForm.validateFields();
    const updatedStep = { ...editingStep, ...values } as Step;

    const newWorkflows = workflows.map((w) =>
      w.id === activeWorkflowId
        ? {
            ...w,
            steps: w.steps.map((s, i) =>
              i === editingStepIndex ? updatedStep : s
            ),
          }
        : w
    );
    onChange(newWorkflows);
    setStepModalOpen(false);
    setEditingStep(null);
  };

  const stepTypeMenuItems = Object.entries(stepTypeConfig).map(([type, config]) => ({
    key: type,
    label: (
      <Space>
        {config.icon}
        {config.label}
      </Space>
    ),
    onClick: () => handleAddStep(type as StepType),
  }));

  const renderStepForm = () => {
    if (!editingStep) return null;

    const commonFields = (
      <>
        <Form.Item name="name" label="步骤名称" rules={[{ required: true }]}>
          <Input placeholder="请输入步骤名称" />
        </Form.Item>
        <Form.Item name="outputVariable" label="输出变量名">
          <Input placeholder="输出结果存储的变量名" />
        </Form.Item>
        <Form.Item name="onError" label="错误处理">
          <Select>
            <Select.Option value="stop">停止执行</Select.Option>
            <Select.Option value="continue">继续执行</Select.Option>
            <Select.Option value="retry">重试</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item
          noStyle
          shouldUpdate={(prev, curr) => prev.onError !== curr.onError}
        >
          {({ getFieldValue }) =>
            getFieldValue('onError') === 'retry' && (
              <Form.Item name="maxRetries" label="最大重试次数">
                <InputNumber min={1} max={10} style={{ width: '100%' }} />
              </Form.Item>
            )
          }
        </Form.Item>
      </>
    );

    const typeSpecificFields = {
      tool_call: (
        <>
          <Form.Item name="toolId" label="工具 ID" rules={[{ required: true }]}>
            <Input placeholder="要调用的工具 ID" />
          </Form.Item>
          <Form.Item name="parameters" label="参数">
            <Input.TextArea
              rows={4}
              placeholder='{"key": "value"}'
              style={{ fontFamily: 'monospace' }}
            />
          </Form.Item>
        </>
      ),
      llm_call: (
        <>
          <Form.Item name="prompt" label="提示词" rules={[{ required: true }]}>
            <Input.TextArea rows={4} placeholder="输入提示词模板" />
          </Form.Item>
          <Form.Item label="模型配置">
            <Space>
              <Form.Item name={['modelConfig', 'temperature']} noStyle>
                <InputNumber
                  min={0}
                  max={2}
                  step={0.1}
                  placeholder="温度"
                  style={{ width: 100 }}
                />
              </Form.Item>
              <Form.Item name={['modelConfig', 'maxTokens']} noStyle>
                <InputNumber
                  min={1}
                  max={128000}
                  placeholder="最大 Tokens"
                  style={{ width: 120 }}
                />
              </Form.Item>
            </Space>
          </Form.Item>
        </>
      ),
      transform: (
        <Form.Item name="transformation" label="转换表达式" rules={[{ required: true }]}>
          <Input.TextArea
            rows={4}
            placeholder="JavaScript 表达式，如: data.map(x => x.value)"
            style={{ fontFamily: 'monospace' }}
          />
        </Form.Item>
      ),
      condition: (
        <Form.Item name="condition" label="条件表达式" rules={[{ required: true }]}>
          <Input.TextArea
            rows={2}
            placeholder="JavaScript 布尔表达式，如: data.success === true"
            style={{ fontFamily: 'monospace' }}
          />
        </Form.Item>
      ),
      loop: null,
      parallel: null,
    };

    return (
      <>
        {commonFields}
        <Divider />
        {typeSpecificFields[editingStep.type]}
      </>
    );
  };

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space>
          <Select
            value={activeWorkflowId}
            onChange={setActiveWorkflowId}
            style={{ width: 200 }}
            options={workflows.map((w) => ({
              label: (
                <Space>
                  {w.name}
                  {w.id === defaultWorkflowId && <StarOutlined style={{ color: '#FAAD14' }} />}
                </Space>
              ),
              value: w.id,
            }))}
          />
          <Button
            size="small"
            onClick={() => onDefaultChange(activeWorkflowId)}
            disabled={activeWorkflowId === defaultWorkflowId}
          >
            设为默认
          </Button>
        </Space>
        <Space>
          <Button icon={<PlusOutlined />} onClick={handleAddWorkflow}>
            新建工作流
          </Button>
          <Button
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDeleteWorkflow(activeWorkflowId)}
            disabled={workflows.length <= 1}
          >
            删除工作流
          </Button>
        </Space>
      </div>

      {activeWorkflow && (
        <div style={{ marginBottom: 8 }}>
          <Input
            value={activeWorkflow.name}
            onChange={(e) => handleUpdateWorkflowName(activeWorkflowId, e.target.value)}
            style={{ marginBottom: 8 }}
            placeholder="工作流名称"
          />
        </div>
      )}

      <Card
        size="small"
        title="步骤列表"
        extra={
          <Dropdown menu={{ items: stepTypeMenuItems }} trigger={['click']}>
            <Button type="primary" icon={<PlusOutlined />}>
              添加步骤
            </Button>
          </Dropdown>
        }
        styles={{ body: { padding: 8, minHeight: 200 } }}
      >
        {activeWorkflow && activeWorkflow.steps.length > 0 ? (
          activeWorkflow.steps.map((step, index) => {
            const config = stepTypeConfig[step.type];
            return (
              <div
                key={step.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '8px 12px',
                  marginBottom: 8,
                  background: '#fafafa',
                  borderRadius: 6,
                  border: '1px solid #f0f0f0',
                }}
              >
                <DragOutlined style={{ marginRight: 8, color: '#999' }} />
                <Tag color={config.color} icon={config.icon}>
                  {config.label}
                </Tag>
                <Text style={{ flex: 1 }}>{step.name}</Text>
                {step.outputVariable && (
                  <Tag style={{ marginRight: 8 }}>→ {step.outputVariable}</Tag>
                )}
                <Button
                  type="text"
                  size="small"
                  icon={<SettingOutlined />}
                  onClick={() => handleEditStep(step, index)}
                />
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => handleDeleteStep(index)}
                />
              </div>
            );
          })
        ) : (
          <Empty description="暂无步骤，点击上方按钮添加" />
        )}
      </Card>

      <Modal
        title="编辑步骤"
        open={stepModalOpen}
        onOk={handleSaveStep}
        onCancel={() => {
          setStepModalOpen(false);
          setEditingStep(null);
        }}
        width={600}
      >
        <Form form={stepForm} layout="vertical">
          {renderStepForm()}
        </Form>
      </Modal>
    </div>
  );
};

export default WorkflowEditor;
