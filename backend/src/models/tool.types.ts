/**
 * Tool 分类
 */
export type ToolCategory = 'data' | 'compute' | 'integration' | 'system' | 'file' | 'network';

/**
 * Tool 执行类型
 */
export type ToolExecutionType = 'builtin' | 'plugin' | 'python' | 'remote';

/**
 * Tool 执行配置
 */
export interface ToolExecution {
  type: ToolExecutionType;
  entrypoint: string;
  runtime?: 'python' | 'nodejs';
  timeout: number;
}

/**
 * Tool 权限配置
 */
export interface ToolPermissions {
  network: boolean;
  filesystem: string[];
  envVars: string[];
}

/**
 * Tool 文件输入配置
 */
export interface ToolFileInput {
  enabled: boolean;
  multiple?: boolean;
  accept?: string;
  outputField?: string;
}

/**
 * JSON Schema 定义
 */
export interface JSONSchema {
  type: string;
  properties?: Record<string, unknown>;
  required?: string[];
  [key: string]: unknown;
}

/**
 * Tool 定义
 */
export interface ToolDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  category: ToolCategory;
  tags: string[];
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  execution: ToolExecution;
  permissions: ToolPermissions;
  fileInput?: ToolFileInput;
}

/**
 * 创建 Tool 请求
 */
export interface CreateToolRequest {
  id?: string;
  name: string;
  version?: string;
  description?: string;
  category: ToolCategory;
  tags?: string[];
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  execution: ToolExecution;
  permissions?: Partial<ToolPermissions>;
  fileInput?: ToolFileInput;
}

/**
 * 更新 Tool 请求
 */
export interface UpdateToolRequest {
  name?: string;
  version?: string;
  description?: string;
  category?: ToolCategory;
  tags?: string[];
  inputSchema?: JSONSchema;
  outputSchema?: JSONSchema;
  execution?: Partial<ToolExecution>;
  permissions?: Partial<ToolPermissions>;
  fileInput?: ToolFileInput;
  status?: string;
}

/**
 * Tool 执行请求
 */
export interface ToolExecutionRequest {
  toolId: string;
  input: Record<string, unknown>;
  agentId?: string;
  sessionId?: string;
}

/**
 * Tool 执行结果
 */
export interface ToolExecutionResult {
  success: boolean;
  output?: Record<string, unknown>;
  error?: string;
  duration: number;
}

/**
 * 内置工具函数类型
 */
export type BuiltinToolFunction = (input: Record<string, unknown>) => Record<string, unknown> | Promise<Record<string, unknown>>;
