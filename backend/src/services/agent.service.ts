import { prisma } from '../config/database.js';
import { restartFeishuWSClient, stopFeishuWSClient } from '../connectors/feishu/index.js';
import type {
  AgentType,
  AgentStatus,
  CreateAgentRequest,
  UpdateAgentRequest,
  AgentConfig,
} from '../models/agent.types.js';
import { SYSTEM_AGENTS, isSystemAgent, getSystemAgent } from './system-agents.js';

/**
 * Agent Service
 * 管理 Agent 实例的 CRUD 操作
 */
export class AgentService {
  /**
   * 创建 Agent
   */
  async create(data: CreateAgentRequest) {
    console.log('[AgentService] Creating agent:', {
      name: data.name,
      type: data.type,
      config: data.config,
      feishuMention: data.feishuMention,
    });
    
    return prisma.agent.create({
      data: {
        name: data.name,
        type: data.type,
        description: data.description,
        config: data.config as any,
        status: data.status || 'created',
        feishuAppId: data.feishuAppId,
        feishuAppSecret: data.feishuAppSecret,
        feishuBotEnabled: data.feishuBotEnabled,
        feishuWorkspace: data.feishuWorkspace,
        feishuMention: data.feishuMention as any,
      },
    });
  }

  /**
   * 获取单个 Agent
   */
  async getById(id: string) {
    if (isSystemAgent(id)) {
      const systemAgent = getSystemAgent(id);
      if (!systemAgent) return null;
      
      const savedConfig = await this.getSystemAgentConfig(id);
      
      const mergedConfig: AgentConfig = {
        ...systemAgent.config,
      };

      if (savedConfig) {
        if (savedConfig.model && systemAgent.editable.model) {
          mergedConfig.model = {
            ...systemAgent.config.model,
            ...savedConfig.model,
          };
        }

        if (savedConfig.systemPrompt && systemAgent.editable.systemPrompt) {
          mergedConfig.systemPrompt = savedConfig.systemPrompt;
        }

        if (savedConfig.capabilities && systemAgent.editable.capabilities) {
          mergedConfig.capabilities = {
            ...systemAgent.config.capabilities,
            ...savedConfig.capabilities,
          };
        }

        if (savedConfig.memory && systemAgent.editable.ui) {
          mergedConfig.memory = {
            ...systemAgent.config.memory,
            ...savedConfig.memory,
          };
        }
      }
      
      return {
        id: systemAgent.id,
        name: systemAgent.name,
        type: 'system_agent' as AgentType,
        subType: systemAgent.subType,
        description: systemAgent.description,
        config: mergedConfig,
        status: 'active' as AgentStatus,
        isSystem: true,
        editable: systemAgent.editable,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }
    
    return prisma.agent.findUnique({
      where: { id },
    });
  }

  /**
   * 获取 Agent 列表（包含系统 Agent）
   */
  async list(options?: {
    type?: AgentType;
    status?: AgentStatus;
    skip?: number;
    take?: number;
    includeSystem?: boolean;
  }) {
    const where: any = {};
    if (options?.type) where.type = options.type;
    if (options?.status) where.status = options.status;

    const [items, total] = await Promise.all([
      prisma.agent.findMany({
        where,
        skip: options?.skip,
        take: options?.take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.agent.count({ where }),
    ]);

    const systemAgents = options?.includeSystem !== false 
      ? await Promise.all(SYSTEM_AGENTS.map(async (sa) => {
          const savedConfig = await this.getSystemAgentConfig(sa.id);
          
          const mergedConfig: AgentConfig = {
            ...sa.config,
          };

          if (savedConfig) {
            if (savedConfig.model && sa.editable.model) {
              mergedConfig.model = {
                ...sa.config.model,
                ...savedConfig.model,
              };
            }

            if (savedConfig.systemPrompt && sa.editable.systemPrompt) {
              mergedConfig.systemPrompt = savedConfig.systemPrompt;
            }

            if (savedConfig.capabilities && sa.editable.capabilities) {
              mergedConfig.capabilities = {
                ...sa.config.capabilities,
                ...savedConfig.capabilities,
              };
            }

            if (savedConfig.memory && sa.editable.ui) {
              mergedConfig.memory = {
                ...sa.config.memory,
                ...savedConfig.memory,
              };
            }
          }
          
          return {
            id: sa.id,
            name: sa.name,
            type: 'system_agent' as AgentType,
            subType: sa.subType,
            description: sa.description,
            config: mergedConfig,
            status: 'active' as AgentStatus,
            isSystem: true,
            editable: sa.editable,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
        }))
      : [];

    return { 
      items: [...systemAgents, ...items], 
      total: total + systemAgents.length 
    };
  }

  /**
   * 更新 Agent
   */
  async update(id: string, data: UpdateAgentRequest) {
    if (isSystemAgent(id)) {
      const systemAgent = getSystemAgent(id);
      if (!systemAgent) {
        throw new Error('System agent not found');
      }

      if (data.config) {
        const savedConfig = await this.getSystemAgentConfig(id);
        
        const mergedConfig: AgentConfig = {
          ...systemAgent.config,
        };

        if (savedConfig) {
          mergedConfig.model = savedConfig.model || systemAgent.config.model;
          mergedConfig.capabilities = savedConfig.capabilities || systemAgent.config.capabilities;
          mergedConfig.memory = savedConfig.memory || systemAgent.config.memory;
          mergedConfig.systemPrompt = savedConfig.systemPrompt;
          mergedConfig.ui = savedConfig.ui || systemAgent.config.ui;
        }

        if (data.config.model && systemAgent.editable.model) {
          mergedConfig.model = {
            ...mergedConfig.model,
            ...data.config.model,
          };
        }

        if (data.config.systemPrompt !== undefined && data.config.systemPrompt !== '' && systemAgent.editable.systemPrompt) {
          mergedConfig.systemPrompt = data.config.systemPrompt;
        }

        if (data.config.capabilities && systemAgent.editable.capabilities) {
          mergedConfig.capabilities = {
            ...mergedConfig.capabilities,
            ...data.config.capabilities,
          };
        }

        if (data.config.memory && systemAgent.editable.ui) {
          mergedConfig.memory = {
            ...mergedConfig.memory,
            ...data.config.memory,
          };
        }

        if (data.config.ui && systemAgent.editable.ui) {
          mergedConfig.ui = {
            ...mergedConfig.ui,
            ...data.config.ui,
          };
        }

        await this.saveSystemAgentConfig(id, mergedConfig);
      }
      
      return this.getById(id);
    }

    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.type !== undefined) updateData.type = data.type;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.feishuAppId !== undefined) updateData.feishuAppId = data.feishuAppId;
    if (data.feishuAppSecret !== undefined) updateData.feishuAppSecret = data.feishuAppSecret;
    if (data.feishuBotEnabled !== undefined) updateData.feishuBotEnabled = data.feishuBotEnabled;
    if (data.feishuWorkspace !== undefined) updateData.feishuWorkspace = data.feishuWorkspace;
    if (data.feishuMention !== undefined) updateData.feishuMention = data.feishuMention;
    
    // 合并 config 而不是直接覆盖
    if (data.config !== undefined) {
      const existingAgent = await this.getById(id);
      if (existingAgent) {
        const existingConfig = existingAgent.config as unknown as AgentConfig;
        const newConfig = data.config as AgentConfig;
        
        // 深度合并 config
        updateData.config = {
          ...existingConfig,
          ...newConfig,
          // 深度合并嵌套对象
          model: {
            ...existingConfig.model,
            ...(newConfig.model || {}),
          },
          capabilities: {
            ...existingConfig.capabilities,
            ...(newConfig.capabilities || {}),
          },
          memory: {
            ...existingConfig.memory,
            ...(newConfig.memory || {}),
          },
          ui: {
            ...existingConfig.ui,
            ...(newConfig.ui || {}),
          },
        } as any;
      } else {
        updateData.config = data.config as any;
      }
    }

    const updated = await prisma.agent.update({
      where: { id },
      data: updateData,
    });

    const hasFeishuConfig = data.feishuAppId && data.feishuAppSecret;
    const shouldEnableFeishu = data.feishuBotEnabled && hasFeishuConfig;
    
    if (shouldEnableFeishu) {
      try {
        await restartFeishuWSClient(id);
      } catch (error) {
        console.error(`[AgentService] Failed to restart Feishu WS client for agent ${id}:`, error);
      }
    } else if (data.feishuBotEnabled === false) {
      await stopFeishuWSClient(id);
    }

    return updated;
  }

  /**
   * 删除 Agent
   */
  async delete(id: string) {
    if (isSystemAgent(id)) {
      throw new Error('Cannot delete system agent');
    }
    
    // 先删除相关的 conversations（由于外键约束）
    await prisma.conversation.deleteMany({
      where: { agentId: id },
    });
    
    // 再删除 agent
    return prisma.agent.delete({
      where: { id },
    });
  }

  /**
   * 更新 Agent 状态
   */
  async updateStatus(id: string, status: AgentStatus) {
    if (isSystemAgent(id)) {
      throw new Error('Cannot update system agent status');
    }
    
    return prisma.agent.update({
      where: { id },
      data: { status },
    });
  }

  /**
   * 获取 Agent 配置
   */
  async getConfig(id: string): Promise<AgentConfig | null> {
    const agent = await this.getById(id);
    if (!agent) return null;
    return agent.config as unknown as AgentConfig;
  }

  /**
   * 检查 Agent 是否可用
   */
  async isAvailable(id: string): Promise<boolean> {
    if (isSystemAgent(id)) {
      return true;
    }
    
    const agent = await this.getById(id);
    return agent?.status === 'active' || agent?.status === 'created';
  }

  /**
   * 保存系统 Agent 的配置
   */
  private async saveSystemAgentConfig(id: string, config: AgentConfig): Promise<void> {
    const key = `system_agent_config_${id}`;
    await prisma.systemConfig.upsert({
      where: { key },
      create: { key, value: config as any },
      update: { value: config as any },
    });
  }

  /**
   * 获取系统 Agent 的配置
   */
  private async getSystemAgentConfig(id: string): Promise<AgentConfig | null> {
    const key = `system_agent_config_${id}`;
    const config = await prisma.systemConfig.findUnique({
      where: { key },
    });
    return config?.value as AgentConfig | null;
  }
}

export const agentService = new AgentService();
