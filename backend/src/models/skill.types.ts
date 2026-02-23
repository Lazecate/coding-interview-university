import type { JSONSchema } from './tool.types.js';

/**
 * Step 类型
 */
export type StepType = 'tool_call' | 'llm_call' | 'transform' | 'condition' | 'loop' | 'parallel';

/**
 * 条件操作符
 */
export type ConditionOperator = 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'matches' | 'in';

/**
 * 分支条件
 */
export interface BranchCondition {
  variable: string;
  operator: ConditionOperator;
  value: string | string[];
}

/**
 * 分支定义
 */
export interface Branch {
  id: string;
  name: string;
  condition: BranchCondition;
  steps: Step[];
}

/**
 * Step 定义
 */
export interface Step {
  id: string;
  name: string;
  type: StepType;
  toolId?: string;
  parameters?: Record<string, unknown>;
  prompt?: string;
  modelConfig?: { temperature?: number; maxTokens?: number };
  transformation?: string;
  outputVariable?: string;
  outputField?: string;
  condition?: string;
  branches?: Branch[];
  defaultSteps?: Step[];
  onError?: 'continue' | 'stop' | 'retry';
  maxRetries?: number;
}

/**
 * Workflow 定义
 */
export interface Workflow {
  id: string;
  name: string;
  description?: string;
  steps: Step[];
  timeout?: number;
}

/**
 * Skill 定义
 */
export interface SkillDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  tags: string[];
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  workflows: Workflow[];
  defaultWorkflowId: string;
  requiredTools?: string[];
  requiredSkills?: string[];
  returnDirect?: boolean;
}

/**
 * 创建 Skill 请求
 */
export interface CreateSkillRequest {
  id: string;
  name: string;
  version?: string;
  description?: string;
  tags?: string[];
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  workflows: Workflow[];
  defaultWorkflowId: string;
  requiredTools?: string[];
  requiredSkills?: string[];
  returnDirect?: boolean;
}

/**
 * 更新 Skill 请求
 */
export interface UpdateSkillRequest {
  name?: string;
  version?: string;
  description?: string;
  tags?: string[];
  inputSchema?: JSONSchema;
  outputSchema?: JSONSchema;
  workflows?: Workflow[];
  defaultWorkflowId?: string;
  requiredTools?: string[];
  requiredSkills?: string[];
  status?: string;
  returnDirect?: boolean;
}

/**
 * Skill 执行请求
 */
export interface SkillExecutionRequest {
  skillId: string;
  workflowId?: string;
  input: Record<string, unknown>;
  agentId?: string;
  sessionId?: string;
}

/**
 * Step 执行结果
 */
export interface StepResult {
  stepId: string;
  stepName: string;
  status: 'completed' | 'failed' | 'skipped';
  output?: Record<string, unknown> | string;
  error?: string;
  duration: number;
}

/**
 * Skill 执行结果
 */
export interface SkillExecutionResult {
  success: boolean;
  output?: Record<string, unknown>;
  error?: string;
  duration: number;
  steps: StepResult[];
  workflowId: string;
}

/**
 * 执行上下文
 */
export interface ExecutionContext {
  skillId: string;
  workflowId: string;
  agentId?: string;
  sessionId?: string;
  variables: Record<string, unknown>;
  input: Record<string, unknown>;
  outputFields: Record<string, unknown | string>;
}

/**
 * 执行进度事件类型
 */
export type ExecutionEventType = 
  | 'skill_start'
  | 'skill_complete'
  | 'workflow_selected'
  | 'step_start'
  | 'step_complete'
  | 'branch_selected'
  | 'tool_start'
  | 'tool_complete';

/**
 * 执行进度事件
 */
export interface ExecutionEvent {
  type: ExecutionEventType;
  timestamp: number;
  data: {
    skillId?: string;
    skillName?: string;
    workflowId?: string;
    workflowName?: string;
    stepId?: string;
    stepName?: string;
    stepType?: StepType;
    branchId?: string;
    branchName?: string;
    toolId?: string;
    toolName?: string;
    status?: 'completed' | 'failed' | 'running';
    duration?: number;
    input?: Record<string, unknown>;
    output?: Record<string, unknown> | string;
    error?: string;
  };
}

/**
 * 执行进度回调函数类型
 */
export type ProgressCallback = (event: ExecutionEvent) => void;
