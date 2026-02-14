/**
 * LLM Provider 服务
 */
import { prisma } from '../config/database.js';
import type { LLMProvider, Prisma } from '@prisma/client';

export interface CreateLLMProviderInput {
  name: string;
  type: string;
  baseUrl: string;
  apiKey?: string;
  models: string[];
  embeddingModels: Array<{ id: string; name: string; dimensions: number }>;
  defaultModel?: string;
  defaultEmbeddingModel?: string;
  maxTokens?: number;
  temperature?: number;
  timeout?: number;
  ollamaConfig?: {
    numCtx?: number;
    numGpu?: number;
    numThread?: number;
  };
  providerConfig?: Record<string, unknown>;
  isDefault?: boolean;
  status?: string;
}

export interface UpdateLLMProviderInput {
  name?: string;
  baseUrl?: string;
  apiKey?: string;
  models?: string[];
  embeddingModels?: Array<{ id: string; name: string; dimensions: number }>;
  defaultModel?: string;
  defaultEmbeddingModel?: string;
  maxTokens?: number;
  temperature?: number;
  timeout?: number;
  ollamaConfig?: {
    numCtx?: number;
    numGpu?: number;
    numThread?: number;
  };
  providerConfig?: Record<string, unknown>;
  isDefault?: boolean;
  status?: string;
}

export const llmProviderService = {
  async list(): Promise<LLMProvider[]> {
    return prisma.lLMProvider.findMany({
      orderBy: { createdAt: 'desc' },
    });
  },

  async getById(id: string): Promise<LLMProvider | null> {
    return prisma.lLMProvider.findUnique({
      where: { id },
    });
  },

  async create(input: CreateLLMProviderInput): Promise<LLMProvider> {
    if (input.isDefault) {
      await prisma.lLMProvider.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    const data: Prisma.LLMProviderCreateInput = {
      name: input.name,
      type: input.type,
      baseUrl: input.baseUrl,
      apiKey: input.apiKey,
      models: input.models as Prisma.InputJsonValue,
      embeddingModels: input.embeddingModels as Prisma.InputJsonValue,
      defaultModel: input.defaultModel,
      defaultEmbeddingModel: input.defaultEmbeddingModel,
      maxTokens: input.maxTokens ?? 4096,
      temperature: input.temperature ?? 0.7,
      timeout: input.timeout ?? 30000,
      ollamaConfig: input.ollamaConfig as Prisma.InputJsonValue,
      providerConfig: input.providerConfig as Prisma.InputJsonValue,
      isDefault: input.isDefault ?? false,
      status: input.status ?? 'active',
    };

    return prisma.lLMProvider.create({ data });
  },

  async update(id: string, input: UpdateLLMProviderInput): Promise<LLMProvider> {
    if (input.isDefault) {
      await prisma.lLMProvider.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const data: Prisma.LLMProviderUpdateInput = {
      name: input.name,
      baseUrl: input.baseUrl,
      apiKey: input.apiKey,
      models: input.models as Prisma.InputJsonValue,
      embeddingModels: input.embeddingModels as Prisma.InputJsonValue,
      defaultModel: input.defaultModel,
      defaultEmbeddingModel: input.defaultEmbeddingModel,
      maxTokens: input.maxTokens,
      temperature: input.temperature,
      timeout: input.timeout,
      ollamaConfig: input.ollamaConfig as Prisma.InputJsonValue,
      providerConfig: input.providerConfig as Prisma.InputJsonValue,
      isDefault: input.isDefault,
      status: input.status,
    };

    return prisma.lLMProvider.update({
      where: { id },
      data,
    });
  },

  async delete(id: string): Promise<LLMProvider> {
    return prisma.lLMProvider.delete({
      where: { id },
    });
  },

  async setDefault(id: string): Promise<LLMProvider> {
    await prisma.lLMProvider.updateMany({
      where: { isDefault: true },
      data: { isDefault: false },
    });

    return prisma.lLMProvider.update({
      where: { id },
      data: { isDefault: true },
    });
  },
};

export default llmProviderService;
