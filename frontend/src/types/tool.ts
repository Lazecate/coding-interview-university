/**
 * Tool 类型定义
 */

export type ToolCategory = 'data' | 'compute' | 'integration' | 'system';
export type ToolExecutionType = 'builtin' | 'plugin' | 'python' | 'remote';
export type ToolStatus = 'active' | 'inactive';

export interface JSONSchema {
  type: string;
  properties?: Record<string, {
    type: string;
    description?: string;
    default?: unknown;
    enum?: string[];
  }>;
  required?: string[];
  [key: string]: unknown;
}

export interface ToolExecution {
  type: ToolExecutionType;
  entrypoint: string;
  runtime?: 'python' | 'nodejs';
  timeout: number;
}

export interface ToolPermissions {
  network: boolean;
  filesystem: string[];
  envVars: string[];
}

export interface ToolFileInput {
  enabled: boolean;
  multiple?: boolean;
  accept?: string;
}

export interface Tool {
  id: string;
  name: string;
  description?: string;
  version: string;
  category: ToolCategory;
  tags?: string[];
  config: {
    inputSchema: JSONSchema;
    outputSchema: JSONSchema;
    execution: ToolExecution;
    permissions: ToolPermissions;
    fileInput?: ToolFileInput;
  };
  status: ToolStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateToolInput {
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

export interface UpdateToolInput {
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

export interface ExecuteToolInput {
  toolId: string;
  input: Record<string, unknown>;
}

export interface ToolResult {
  success: boolean;
  output?: Record<string, unknown>;
  error?: string;
  duration: number;
}
