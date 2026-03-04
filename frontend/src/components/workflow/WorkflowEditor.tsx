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
  Alert,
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
import type { Workflow, Step, StepType, Branch, ConditionOperator, JSONSchema } from '../../types';

const { Text } = Typography;

interface WorkflowEditorProps {
  workflows: Workflow[];
  onChange: (workflows: Workflow[]) => void;
  defaultWorkflowId: string;
  onDefaultChange: (id: string) => void;
  inputSchema?: JSONSchema;
  outputSchema?: JSONSchema;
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

const operatorOptions: { label: string; value: ConditionOperator }[] = [
  { label: '等于 (eq)', value: 'eq' },
  { label: '不等于 (ne)', value: 'ne' },
  { label: '大于 (gt)', value: 'gt' },
  { label: '小于 (lt)', value: 'lt' },
  { label: '大于等于 (gte)', value: 'gte' },
  { label: '小于等于 (lte)', value: 'lte' },
  { label: '包含 (contains)', value: 'contains' },
  { label: '匹配正则 (matches)', value: 'matches' },
  { label: '在列表中 (in)', value: 'in' },
];

interface BranchEditorProps {
  branches: Branch[];
  defaultSteps: Step[];
  onChange: (branches: Branch[], defaultSteps: Step[]) => void;
  outputFieldOptions: { label: string; value: string }[];
  variableOptions: { label: string; value: string; type: 'input' | 'intermediate' }[];
}

interface BranchEditorWrapperProps {
  value?: Branch[];
  onChange?: (value: Branch[]) => void;
  outputFieldOptions: { label: string; value: string }[];
  variableOptions: { label: string; value: string; type: 'input' | 'intermediate' }[];
}

const BranchEditorWrapper: React.FC<BranchEditorWrapperProps> = ({ value = [], onChange, outputFieldOptions, variableOptions }) => {
  const form = Form.useFormInstance();
  
  const defaultSteps = Form.useWatch('defaultSteps', form) || [];
  
  const handleChange = (branches: Branch[], newDefaultSteps: Step[]) => {
    onChange?.(branches);
    form.setFieldValue('defaultSteps', newDefaultSteps);
  };

  return (
    <BranchEditor
      branches={value}
      defaultSteps={defaultSteps}
      onChange={handleChange}
      outputFieldOptions={outputFieldOptions}
      variableOptions={variableOptions}
    />
  );
};

interface HiddenArrayFieldProps {
  value?: Step[];
  onChange?: (value: Step[]) => void;
}

const HiddenArrayField: React.FC<HiddenArrayFieldProps> = ({ value, onChange }) => {
  React.useEffect(() => {
    if (value === undefined && onChange) {
      onChange([]);
    }
  }, []);
  return null;
};

const BranchEditor: React.FC<BranchEditorProps> = ({ branches, defaultSteps, onChange, outputFieldOptions, variableOptions }) => {
  const [expandedBranch, setExpandedBranch] = useState<string | null>(null);
  const [editingBranchStep, setEditingBranchStep] = useState<{ branchIndex: number; stepIndex: number } | null>(null);
  const [branchStepModalOpen, setBranchStepModalOpen] = useState(false);
  const [branchStepForm] = Form.useForm();
  const [addStepMenuBranch, setAddStepMenuBranch] = useState<number | null>(null);

  const handleAddBranch = () => {
    const newBranch: Branch = {
      id: generateId(),
      name: `分支 ${branches.length + 1}`,
      condition: { variable: '', operator: 'eq', value: '' },
      steps: [],
    };
    onChange([...branches, newBranch], defaultSteps);
    setExpandedBranch(newBranch.id);
  };

  const handleUpdateBranch = (index: number, updates: Partial<Branch>) => {
    const newBranches = [...branches];
    newBranches[index] = { ...newBranches[index], ...updates };
    onChange(newBranches, defaultSteps);
  };

  const handleDeleteBranch = (index: number) => {
    const newBranches = branches.filter((_, i) => i !== index);
    onChange(newBranches, defaultSteps);
  };

  const handleAddStepToBranch = (branchIndex: number, type: StepType) => {
    const newStep: Step = {
      id: generateId(),
      name: stepTypeConfig[type].label,
      type,
      onError: 'stop',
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
      newStep.branches = [];
      newStep.defaultSteps = [];
    }

    const newBranches = [...branches];
    newBranches[branchIndex] = {
      ...newBranches[branchIndex],
      steps: [...newBranches[branchIndex].steps, newStep],
    };
    onChange(newBranches, defaultSteps);
    setAddStepMenuBranch(null);
  };

  const handleEditBranchStep = (branchIndex: number, stepIndex: number) => {
    const step = branches[branchIndex].steps[stepIndex];
    setEditingBranchStep({ branchIndex, stepIndex });
    
    // 将 parameters 对象转换为 JSON 字符串，以便在 TextArea 中显示
    const formValues = {
      ...step,
      parameters: step.parameters ? JSON.stringify(step.parameters, null, 2) : '',
    };
    
    branchStepForm.setFieldsValue(formValues);
    setBranchStepModalOpen(true);
  };

  const handleDeleteBranchStep = (branchIndex: number, stepIndex: number) => {
    const newBranches = [...branches];
    newBranches[branchIndex] = {
      ...newBranches[branchIndex],
      steps: newBranches[branchIndex].steps.filter((_, i) => i !== stepIndex),
    };
    onChange(newBranches, defaultSteps);
  };

  const handleSaveBranchStep = () => {
    if (!editingBranchStep) return;
    
    const values = branchStepForm.getFieldsValue();
    
    // 将 parameters JSON 字符串解析回对象
    let parsedValues = { ...values };
    if (values.parameters && typeof values.parameters === 'string') {
      try {
        parsedValues.parameters = JSON.parse(values.parameters);
      } catch (e) {
        parsedValues.parameters = values.parameters;
      }
    }
    
    const newBranches = [...branches];
    newBranches[editingBranchStep.branchIndex].steps[editingBranchStep.stepIndex] = {
      ...newBranches[editingBranchStep.branchIndex].steps[editingBranchStep.stepIndex],
      ...parsedValues,
    };
    onChange(newBranches, defaultSteps);
    setBranchStepModalOpen(false);
    setEditingBranchStep(null);
  };

  const renderBranchStepForm = () => {
    if (!editingBranchStep) return null;
    const step = branches[editingBranchStep.branchIndex].steps[editingBranchStep.stepIndex];

    const commonFields = (
      <>
        <Form.Item name="name" label="步骤名称" rules={[{ required: true }]}>
          <Input placeholder="请输入步骤名称" />
        </Form.Item>
        <Form.Item name="outputVariable" label="中间变量名">
          <Input placeholder="输出结果存储的中间变量名" />
        </Form.Item>
        <Form.Item name="outputField" label="Skill 输出字段">
          <Select
            allowClear
            placeholder="选择映射到 Skill 输出 Schema 的字段"
            options={outputFieldOptions}
          />
        </Form.Item>
        <Form.Item name="onError" label="错误处理">
          <Select>
            <Select.Option value="stop">停止执行</Select.Option>
            <Select.Option value="continue">继续执行</Select.Option>
            <Select.Option value="retry">重试</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item noStyle shouldUpdate={(prev, curr) => prev.onError !== curr.onError}>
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
            <Input.TextArea rows={4} placeholder='{"key": "value"}' style={{ fontFamily: 'monospace' }} />
          </Form.Item>
        </>
      ),
      llm_call: (
        <>
          <Form.Item label="可用变量">
            <Space wrap>
              {variableOptions.map((v, i) => (
                <Tag
                  key={i}
                  color={v.type === 'input' ? 'blue' : 'green'}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    const currentPrompt = branchStepForm.getFieldValue('prompt') || '';
                    branchStepForm.setFieldValue('prompt', currentPrompt + `\${variables.${v.value}}`);
                  }}
                >
                  {v.label} {v.type === 'input' ? '(输入)' : '(中间)'}
                </Tag>
              ))}
              {variableOptions.length === 0 && (
                <Text type="secondary">暂无可用变量</Text>
              )}
            </Space>
          </Form.Item>
          <Form.Item name="prompt" label="提示词" rules={[{ required: true }]}>
            <Input.TextArea rows={4} placeholder="输入提示词模板，点击上方变量插入" />
          </Form.Item>
          <Form.Item label="模型配置">
            <Space>
              <Form.Item name={['modelConfig', 'temperature']} noStyle>
                <InputNumber min={0} max={2} step={0.1} placeholder="温度" style={{ width: 100 }} />
              </Form.Item>
              <Form.Item name={['modelConfig', 'maxTokens']} noStyle>
                <InputNumber min={1} max={128000} placeholder="最大 Tokens" style={{ width: 120 }} />
              </Form.Item>
            </Space>
          </Form.Item>
        </>
      ),
      transform: (
        <Form.Item name="transformation" label="转换表达式" rules={[{ required: true }]}>
          <Input.TextArea rows={4} placeholder="JavaScript 表达式" style={{ fontFamily: 'monospace' }} />
        </Form.Item>
      ),
      condition: (
        <Alert type="warning" message="嵌套条件分支暂不支持在子步骤中编辑" style={{ marginBottom: 16 }} />
      ),
      loop: null,
      parallel: null,
    };

    return (
      <>
        {commonFields}
        <Divider />
        {typeSpecificFields[step.type]}
      </>
    );
  };

  const stepTypeMenuItems = Object.entries(stepTypeConfig)
    .filter(([type]) => type !== 'condition')
    .map(([type, config]) => ({
      key: type,
      label: (
        <Space>
          {config.icon}
          {config.label}
        </Space>
      ),
      onClick: () => {
        if (addStepMenuBranch !== null) {
          handleAddStepToBranch(addStepMenuBranch, type as StepType);
        }
      },
    }));

  return (
    <div>
      {branches.map((branch, branchIndex) => (
        <Card
          key={branch.id}
          size="small"
          style={{ marginBottom: 8 }}
          title={
            <Space>
              <Text strong>{branch.name}</Text>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {branch.condition.variable} {branch.condition.operator} {String(branch.condition.value)}
              </Text>
            </Space>
          }
          extra={
            <Space>
              <Button
                type="text"
                size="small"
                onClick={() => setExpandedBranch(expandedBranch === branch.id ? null : branch.id)}
              >
                {expandedBranch === branch.id ? '收起' : '展开'}
              </Button>
              <Button type="text" size="small" danger onClick={() => handleDeleteBranch(branchIndex)}>
                删除
              </Button>
            </Space>
          }
        >
          {expandedBranch === branch.id && (
            <div>
              <Form layout="vertical" size="small">
                <Form.Item label="分支名称">
                  <Input
                    value={branch.name}
                    onChange={(e) => handleUpdateBranch(branchIndex, { name: e.target.value })}
                  />
                </Form.Item>
                <Form.Item label="条件配置">
                  <Space>
                    <Select
                      placeholder="选择变量"
                      value={branch.condition.variable || undefined}
                      onChange={(v) =>
                        handleUpdateBranch(branchIndex, {
                          condition: { ...branch.condition, variable: v },
                        })
                      }
                      options={variableOptions.map((v) => ({
                        label: `${v.label} ${v.type === 'input' ? '(输入)' : '(中间)'}`,
                        value: v.value,
                      }))}
                      style={{ width: 180 }}
                      allowClear
                    />
                    <Select
                      value={branch.condition.operator}
                      onChange={(v) =>
                        handleUpdateBranch(branchIndex, {
                          condition: { ...branch.condition, operator: v as ConditionOperator },
                        })
                      }
                      options={operatorOptions}
                      style={{ width: 140 }}
                    />
                    <Input
                      placeholder="比较值"
                      value={String(branch.condition.value)}
                      onChange={(e) =>
                        handleUpdateBranch(branchIndex, {
                          condition: { ...branch.condition, value: e.target.value },
                        })
                      }
                      style={{ width: 120 }}
                    />
                  </Space>
                </Form.Item>
              </Form>
              <Divider style={{ margin: '12px 0' }}>子步骤</Divider>
              {branch.steps.length > 0 ? (
                branch.steps.map((step, stepIndex) => (
                  <div
                    key={step.id}
                    style={{
                      padding: '8px 12px',
                      marginBottom: 4,
                      background: '#fafafa',
                      borderRadius: 4,
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    <Tag color={stepTypeConfig[step.type]?.color}>{stepTypeConfig[step.type]?.label}</Tag>
                    <Text style={{ flex: 1, marginLeft: 8 }}>{step.name}</Text>
                    <Button
                      type="text"
                      size="small"
                      icon={<SettingOutlined />}
                      onClick={() => handleEditBranchStep(branchIndex, stepIndex)}
                    />
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => handleDeleteBranchStep(branchIndex, stepIndex)}
                    />
                  </div>
                ))
              ) : (
                <Empty description="暂无子步骤" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              )}
              <Dropdown
                menu={{ items: stepTypeMenuItems }}
                trigger={['click']}
                onOpenChange={(open) => {
                  if (open) setAddStepMenuBranch(branchIndex);
                }}
              >
                <Button type="dashed" size="small" block icon={<PlusOutlined />} style={{ marginTop: 8 }}>
                  添加子步骤
                </Button>
              </Dropdown>
            </div>
          )}
        </Card>
      ))}
      <Button type="dashed" block icon={<PlusOutlined />} onClick={handleAddBranch}>
        添加分支
      </Button>

      <Modal
        title="编辑子步骤"
        open={branchStepModalOpen}
        onOk={handleSaveBranchStep}
        onCancel={() => {
          setBranchStepModalOpen(false);
          setEditingBranchStep(null);
        }}
        width={600}
      >
        <Form form={branchStepForm} layout="vertical">
          {renderBranchStepForm()}
        </Form>
      </Modal>
    </div>
  );
};

export const WorkflowEditor: React.FC<WorkflowEditorProps> = ({
  workflows,
  onChange,
  defaultWorkflowId,
  onDefaultChange,
  inputSchema,
  outputSchema,
}) => {
  const [activeWorkflowId, setActiveWorkflowId] = useState<string>(
    workflows[0]?.id || 'main'
  );
  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [editingStep, setEditingStep] = useState<Step | null>(null);
  const [editingStepIndex, setEditingStepIndex] = useState<number>(-1);
  const [stepForm] = Form.useForm();

  const activeWorkflow = workflows.find((w) => w.id === activeWorkflowId);

  const outputFieldOptions = outputSchema?.properties
    ? Object.keys(outputSchema.properties).map((key) => ({
        label: `${key}${outputSchema.properties![key]?.description ? ` (${outputSchema.properties![key].description})` : ''}`,
        value: key,
      }))
    : [];

  const inputFieldOptions = inputSchema?.properties
    ? Object.keys(inputSchema.properties).map((key) => ({
        label: `${key}${inputSchema.properties![key]?.description ? ` (${inputSchema.properties![key].description})` : ''}`,
        value: key,
      }))
    : [];

  const collectIntermediateVariables = (steps: Step[]): string[] => {
    const vars: string[] = [];
    for (const step of steps) {
      if (step.outputVariable) {
        vars.push(step.outputVariable);
      }
      if (step.branches) {
        for (const branch of step.branches) {
          vars.push(...collectIntermediateVariables(branch.steps));
        }
      }
      if (step.defaultSteps) {
        vars.push(...collectIntermediateVariables(step.defaultSteps));
      }
    }
    return vars;
  };

  const intermediateVariables = activeWorkflow ? collectIntermediateVariables(activeWorkflow.steps) : [];

  const allVariableOptions = [
    ...inputFieldOptions.map((opt) => ({ ...opt, type: 'input' as const })),
    ...intermediateVariables.map((v) => ({ label: v, value: v, type: 'intermediate' as const })),
  ];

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
        newStep.branches = [];
        newStep.defaultSteps = [];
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
    
    // 将 parameters 对象转换为 JSON 字符串，以便在 TextArea 中显示
    const formValues = {
      ...step,
      parameters: step.parameters ? JSON.stringify(step.parameters, null, 2) : '',
    };
    
    stepForm.setFieldsValue(formValues);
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
    
    // 将 parameters JSON 字符串解析回对象
    let parsedValues = { ...values };
    if (values.parameters && typeof values.parameters === 'string') {
      try {
        parsedValues.parameters = JSON.parse(values.parameters);
      } catch (e) {
        parsedValues.parameters = values.parameters;
      }
    }
    
    const updatedStep = { ...editingStep, ...parsedValues } as Step;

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
        <Form.Item name="outputVariable" label="中间变量名">
          <Input placeholder="输出结果存储的中间变量名" />
        </Form.Item>
        <Form.Item name="outputField" label="Skill 输出字段">
          <Select
            allowClear
            placeholder="选择映射到 Skill 输出 Schema 的字段"
            options={outputFieldOptions}
          />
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
          <Form.Item label="可用变量">
            <Space wrap>
              {allVariableOptions.map((v, i) => (
                <Tag
                  key={i}
                  color={v.type === 'input' ? 'blue' : 'green'}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    const currentPrompt = stepForm.getFieldValue('prompt') || '';
                    stepForm.setFieldValue('prompt', currentPrompt + `\${variables.${v.value}}`);
                  }}
                >
                  {v.label} {v.type === 'input' ? '(输入)' : '(中间)'}
                </Tag>
              ))}
              {allVariableOptions.length === 0 && (
                <Text type="secondary">暂无可用变量</Text>
              )}
            </Space>
          </Form.Item>
          <Form.Item name="prompt" label="提示词" rules={[{ required: true }]}>
            <Input.TextArea rows={4} placeholder="输入提示词模板，点击上方变量插入" />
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
        <>
          <Alert
            type="info"
            message="条件分支说明"
            description="条件分支根据变量的值选择执行不同的步骤。每个分支包含一个条件和对应的子步骤。"
            style={{ marginBottom: 16 }}
          />
          <Form.Item name="branches" label="分支配置">
            <BranchEditorWrapper outputFieldOptions={outputFieldOptions} variableOptions={allVariableOptions} />
          </Form.Item>
          <Form.Item name="defaultSteps" noStyle hidden>
            <HiddenArrayField />
          </Form.Item>
        </>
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
            style={{ width: 280 }}
            options={workflows.map((w) => ({
              label: (
                <Space>
                  {w.name}
                  <Text type="secondary" style={{ fontSize: 11 }}>({w.id})</Text>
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
          {inputFieldOptions.length > 0 && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 8 }}
              message={
                <span>
                  可用输入变量: {inputFieldOptions.map((f, i) => (
                    <Tag key={i} style={{ marginRight: 4 }}>{f.label}</Tag>
                  ))}
                </span>
              }
            />
          )}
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
                  <Tag style={{ marginRight: 4 }}>变量: {step.outputVariable}</Tag>
                )}
                {step.outputField && (
                  <Tag color="blue" style={{ marginRight: 8 }}>输出: {step.outputField}</Tag>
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
