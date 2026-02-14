/**
 * Skill 类型定义
 */

import type { JSONSchema } from './tool';

export type StepType = 'tool_call' | 'llm_call' | 'transform' | 'condition' | 'loop' | 'parallel';
export type SkillStatus = 'active' | 'inactive';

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
  condition?: string;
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
  output?: Record<string, unknown>;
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
