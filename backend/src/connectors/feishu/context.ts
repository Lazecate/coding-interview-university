/**
 * 飞书工具执行上下文
 * 用于在 Tool 执行时获取 Agent 配置信息
 */

interface AgentContext {
  agentId: string;
  agentConfig: Record<string, unknown>;
}

let currentContext: AgentContext | null = null;

/**
 * 设置当前执行上下文
 */
export function setAgentContext(agentId: string, agentConfig: Record<string, unknown>): void {
  currentContext = { agentId, agentConfig };
}

/**
 * 获取当前执行上下文
 */
export function getAgentContext(): AgentContext | null {
  return currentContext;
}

/**
 * 清除当前执行上下文
 */
export function clearAgentContext(): void {
  currentContext = null;
}

/**
 * 获取当前 Agent ID
 */
export function getCurrentAgentId(): string | undefined {
  return currentContext?.agentId;
}

/**
 * 获取当前 Agent 配置
 */
export function getCurrentAgentConfig(): Record<string, unknown> | undefined {
  return currentContext?.agentConfig;
}
