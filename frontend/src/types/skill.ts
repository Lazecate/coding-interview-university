/**
 * Skill 类型定义
 */

import type { JSONSchema } from './tool';

export type StepType = 'tool_call' | 'llm_call' | 'transform' | 'condition' | 'loop' | 'parallel';
export type SkillStatus = 'active' | 'inactive';

export type ConditionOperator = 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'matches' | 'in';

export interface BranchCondition {
  variable: string;
  operator: ConditionOperator;
  value: string | string[];
}

export interface Branch {
  id: string;
  name: string;
  condition: BranchCondition;
  steps: Step[];
}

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

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  steps: Step[];
  timeout?: number;
}

export interface Skill {
  id: string;
  name: string;
  description?: string;
  version: string;
  tags?: string[];
  config: {
    inputSchema: JSONSchema;
    outputSchema: JSONSchema;
    workflows: Workflow[];
    defaultWorkflowId: string;
    requiredTools?: string[];
    requiredSkills?: string[];
    returnDirect?: boolean;
  };
  status: SkillStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSkillInput {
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

export interface UpdateSkillInput {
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

export interface ExecuteSkillInput {
  skillId: string;
  workflowId?: string;
  input: Record<string, unknown>;
}

export interface StepResult {
  stepId: string;
  stepName: string;
  status: 'completed' | 'failed' | 'skipped';
  output?: Record<string, unknown> | string;
  error?: string;
  duration: number;
}

export interface ExecutionResult {
  success: boolean;
  output?: Record<string, unknown>;
  error?: string;
  duration: number;
  steps: StepResult[];
  workflowId: string;
}

export type ExecutionEventType = 
  | 'skill_start'
  | 'skill_complete'
  | 'workflow_selected'
  | 'step_start'
  | 'step_complete'
  | 'branch_selected'
  | 'tool_start'
  | 'tool_complete';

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
