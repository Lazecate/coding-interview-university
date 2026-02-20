/**
 * Tool Creator Agent Types
 * 工具创建代理相关类型定义
 */

export type ToolCategory = 'compute' | 'data' | 'system' | 'network' | 'file' | 'custom';
export type ExecutionType = 'builtin' | 'plugin' | 'python' | 'remote';

export interface ToolProperties {
  name: string;
  displayName?: string;
  description: string;
  category: ToolCategory;
  tags: string[];
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  executionType: ExecutionType;
  entrypoint?: string;
  timeout?: number;
  permissions?: {
    network?: boolean;
    filesystem?: string[];
    envVars?: string[];
  };
}

export interface DialogMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

export interface ToolCreationSession {
  id: string;
  userId?: string;
  status: SessionStatus;
  collectedProps: Partial<ToolProperties>;
  messages: DialogMessage[];
  createdAt: Date;
  updatedAt: Date;
}

export type SessionStatus = 
  | 'idle'
  | 'collecting'
  | 'analyzing'
  | 'duplicate_check'
  | 'generating'
  | 'validating'
  | 'ready'
  | 'creating'
  | 'completed'
  | 'error';

export interface DuplicateCheckResult {
  hasDuplicate: boolean;
  duplicates: DuplicateTool[];
  similarity?: number;
}

export interface DuplicateTool {
  id: string;
  name: string;
  description: string;
  similarity: number;
  matchType: 'name' | 'description' | 'schema';
}

export interface CodeGenerationResult {
  success: boolean;
  code?: string;
  testCode?: string;
  error?: string;
}

export interface ToolCreationResult {
  success: boolean;
  toolId?: string;
  tool?: unknown;
  error?: string;
  duplicateCheck?: DuplicateCheckResult;
  session?: ToolCreationSession;
  generatedCode?: string;
  savedConfig?: {
    inputSchema?: Record<string, unknown>;
    outputSchema?: Record<string, unknown>;
  };
}

export interface IntentAnalysis {
  type: 'create_tool' | 'modify_tool' | 'query_tool' | 'unknown';
  extractedProps: Partial<ToolProperties>;
  confidence: number;
  missingProps: (keyof ToolProperties)[];
  suggestedQuestions: string[];
}

export interface GoalAnalysis {
  isComplex: boolean;
  subGoals: string[];
  suggestedTools: ToolProperties[];
  dependencies: string[];
}
