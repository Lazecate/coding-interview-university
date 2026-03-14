/**
 * Agent 任务分派内置工具
 * 主 Agent 通过 ReAct 循环调用此工具，将子任务分派给专业子 Agent
 */

import { chatService } from '../../services/chat.service.js';
import { agentService } from '../../services/agent.service.js';

/**
 * 单任务分派：将子任务发给指定 Agent
 */
export async function delegateToAgent(
  input: { agentName: string; task: string },
): Promise<Record<string, unknown>> {
  const { agentName, task } = input;

  if (!agentName || !task) {
    return { error: 'agentName and task are required' };
  }

  try {
    const agents = await agentService.list({});
    const target = agents.items.find(
      (a: { name: string }) => a.name === agentName,
    );

    if (!target) {
      const available = agents.items.map((a: { name: string }) => a.name);
      return {
        error: `Agent "${agentName}" not found`,
        availableAgents: available,
      };
    }

    const result = await chatService.chat(target.id, { message: task });

    return {
      agentName,
      response: result.content,
      usage: result.usage,
    };
  } catch (error) {
    return {
      error: `Delegation failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * 并行分派：同时将多个子任务发给不同 Agent
 */
export async function delegateParallel(
  input: { tasks: Array<{ agentName: string; task: string }> },
): Promise<Record<string, unknown>> {
  if (!Array.isArray(input.tasks) || input.tasks.length === 0) {
    return { error: 'tasks array is required and must not be empty' };
  }

  const agents = await agentService.list({});
  const agentMap = new Map(
    agents.items.map((a: { name: string; id: string }) => [a.name, a.id]),
  );

  const results = await Promise.allSettled(
    input.tasks.map(async (t) => {
      const targetId = agentMap.get(t.agentName);
      if (!targetId) {
        return { agentName: t.agentName, error: `Agent "${t.agentName}" not found` };
      }
      const result = await chatService.chat(targetId, { message: t.task });
      return { agentName: t.agentName, response: result.content };
    }),
  );

  return {
    results: results.map((r) =>
      r.status === 'fulfilled'
        ? r.value
        : { error: r.reason?.message || 'Unknown error' },
    ),
  };
}
