/**
 * System Agents
 * 系统预定义 Agent 定义
 */
import type { AgentConfig } from '../models/agent.types.js';

export interface SystemAgentDefinition {
  id: string;
  type: 'system_agent';
  subType: 'tool_creator' | 'skill_creator';
  name: string;
  description: string;
  config: AgentConfig;
  editable: {
    model: boolean;
    systemPrompt: boolean;
    capabilities: boolean;
    ui: boolean;
  };
}

export const SYSTEM_AGENTS: SystemAgentDefinition[] = [
  {
    id: '001',
    type: 'system_agent',
    subType: 'tool_creator',
    name: '工具创建助手',
    description: '通过对话引导用户创建新工具，自动生成工具定义和执行代码',
    config: {
      model: {
        provider: '',
        modelId: '',
        temperature: 0.3,
        maxTokens: 4000,
      },
      capabilities: {
        type: 'tool',
        allowedTools: [],
      },
      memory: {
        type: 'short_term',
        maxHistory: 50,
      },
    },
    editable: {
      model: true,
      systemPrompt: true,
      capabilities: false,
      ui: false,
    },
  },
  {
    id: '002',
    type: 'system_agent',
    subType: 'skill_creator',
    name: '技能创建助手',
    description: '通过对话引导用户创建新技能，编排多个工具完成复杂任务',
    config: {
      model: {
        provider: '',
        modelId: '',
        temperature: 0.3,
        maxTokens: 4000,
      },
      capabilities: {
        type: 'skill',
        allowedSkills: [],
        allowedTools: [],
      },
      memory: {
        type: 'short_term',
        maxHistory: 50,
      },
    },
    editable: {
      model: true,
      systemPrompt: true,
      capabilities: false,
      ui: false,
    },
  },
];

export function getSystemAgent(id: string): SystemAgentDefinition | undefined {
  return SYSTEM_AGENTS.find(agent => agent.id === id);
}

export function isSystemAgent(id: string): boolean {
  return SYSTEM_AGENTS.some(agent => agent.id === id);
}
