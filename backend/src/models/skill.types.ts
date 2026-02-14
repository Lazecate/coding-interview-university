import type { JSONSchema } from './tool.types.js';

/**
 * Step 类型
 */
export type StepType = 'tool_call' | 'llm_call' | 'transform' | 'condition' | 'loop' | 'parallel';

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
  condition?: string;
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
  output?: Record<string, unknown>;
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
}
