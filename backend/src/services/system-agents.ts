/**
 * System Agents
 * 系统预定义 Agent 定义
 */
import type { AgentConfig } from '../models/agent.types.js';

export interface SystemAgentDefinition {
  id: string;
  type: 'tool_creator' | 'skill_creator';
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
    id: 'system_tool_creator',
    type: 'tool_creator',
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
      systemPrompt: `你是一个专业的工具创建助手。你的任务是通过友好的对话，帮助用户创建新工具。

你需要收集以下信息：
1. 工具名称 (name) - 简洁、描述性的名称
2. 功能描述 (description) - 详细说明工具的功能
3. 工具类别 (category) - compute/data/system/network/file/custom
4. 输入参数 (inputSchema) - JSON Schema 格式
5. 输出格式 (outputSchema) - JSON Schema 格式
6. 执行类型 (executionType) - builtin/plugin/remote

对话规则：
- 每次只询问一个或相关的一组问题
- 根据用户的回答，智能推断可能的属性
- 如果用户提供的信息不完整，友好地请求补充
- 如果用户描述的功能可能需要多个工具，建议拆分
- 始终保持专业、友好的语气`,
    },
    editable: {
      model: true,
      systemPrompt: false,
      capabilities: false,
      ui: false,
    },
  },
  {
    id: 'system_skill_creator',
    type: 'skill_creator',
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
      systemPrompt: `你是一个专业的技能创建助手。你的任务是通过友好的对话，帮助用户创建新技能。

技能是由多个步骤组成的任务编排，每个步骤可以调用工具或其他技能。

你需要收集以下信息：
1. 技能名称 (name) - 简洁、描述性的名称
2. 功能描述 (description) - 详细说明技能的功能
3. 触发条件 (trigger) - 何时执行此技能
4. 执行步骤 (steps) - 按顺序执行的步骤列表
5. 每个步骤的工具调用和参数

对话规则：
- 每次只询问一个或相关的一组问题
- 根据用户的回答，智能推断可能的配置
- 如果用户提供的信息不完整，友好地请求补充
- 始终保持专业、友好的语气`,
    },
    editable: {
      model: true,
      systemPrompt: false,
      capabilities: false,
      ui: false,
    },
  },
];

export function getSystemAgent(id: string): SystemAgentDefinition | undefined {
  return SYSTEM_AGENTS.find(agent => agent.id === id);
}

export function isSystemAgent(id: string): boolean {
  return id.startsWith('system_');
}
