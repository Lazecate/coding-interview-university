import type { LLMProvider, ChatParams, ChatResponse, StreamChunk, ModelInfo, ProviderConfig } from './types.js';
import { OpenAIProvider } from './providers/openai.provider.js';
import { AnthropicProvider } from './providers/anthropic.provider.js';
import { OllamaProvider } from './providers/ollama.provider.js';
import { ZhipuProvider } from './providers/zhipu.provider.js';
import { SiliconFlowProvider } from './providers/siliconflow.provider.js';
import { BailianProvider } from './providers/bailian.provider.js';
import { prisma } from '../config/database.js';

interface ProviderWrapper {
  provider: LLMProvider;
  dbId: string;
  providerConfig?: Record<string, unknown>;
  ollamaConfig?: { numCtx?: number; numGpu?: number; numThread?: number };
}

/**
 * LLM Service
 * 统一管理多个 LLM Provider，从数据库动态加载配置
 */
export class LLMService {
  private providers: Map<string, ProviderWrapper> = new Map();
  private providerByDbId: Map<string, ProviderWrapper> = new Map();
  private initialized = false;

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    await this.reloadProviders();
    this.initialized = true;
  }

  async reloadProviders(): Promise<void> {
    this.providers.clear();
    this.providerByDbId.clear();

    const dbProviders = await prisma.lLMProvider.findMany({
      where: { status: 'active' },
    });

    for (const dbProvider of dbProviders) {
      try {
        const wrapper = this.createProviderFromDb(dbProvider);
        if (wrapper) {
          this.providers.set(dbProvider.type, wrapper);
          this.providerByDbId.set(dbProvider.id, wrapper);
        }
      } catch (error) {
        console.error(`Failed to initialize provider ${dbProvider.name}:`, error);
      }
    }
  }

  private createProviderFromDb(dbProvider: {
    id: string;
    type: string;
    baseUrl: string;
    apiKey: string | null;
    models: unknown;
    embeddingModels: unknown;
    temperature: number;
    maxTokens: number;
    timeout: number;
    ollamaConfig: unknown;
    providerConfig: unknown;
  }): ProviderWrapper | null {
    const models = dbProvider.models as string[];
    const embeddingModelsData = dbProvider.embeddingModels as Array<{ id: string; name: string; dimensions: number }> | null;
    const ollamaConfig = dbProvider.ollamaConfig as { numCtx?: number; numGpu?: number; numThread?: number } | null;
    const providerConfig = dbProvider.providerConfig as Record<string, unknown> | null;

    const config: ProviderConfig = {
      apiKey: dbProvider.apiKey || undefined,
      baseUrl: dbProvider.baseUrl,
      chatModels: models.map(id => ({ id, name: id, type: 'chat' as const })),
      embeddingModels: embeddingModelsData?.map(e => ({ id: e.id, name: e.name, type: 'embedding' as const })) || [],
    };

    let provider: LLMProvider;

    switch (dbProvider.type) {
      case 'openai':
        provider = new OpenAIProvider({
          ...config,
          apiKey: dbProvider.apiKey || '',
        });
        break;

      case 'anthropic':
        provider = new AnthropicProvider({
          ...config,
          apiKey: dbProvider.apiKey || '',
        });
        break;

      case 'ollama':
        provider = new OllamaProvider({
          ...config,
          baseUrl: dbProvider.baseUrl || 'http://localhost:11434',
          chatModels: models.map(id => ({ 
            id, 
            name: id,
            type: 'chat' as const,
            numCtx: ollamaConfig?.numCtx,
          })),
        });
        break;

      case 'zhipu':
        provider = new ZhipuProvider({
          ...config,
          apiKey: dbProvider.apiKey || '',
        });
        break;

      case 'siliconflow':
        provider = new SiliconFlowProvider({
          ...config,
          apiKey: dbProvider.apiKey || '',
        });
        break;

      case 'bailian':
        provider = new BailianProvider({
          ...config,
          apiKey: dbProvider.apiKey || '',
        });
        break;

      default:
        console.warn(`Unknown provider type: ${dbProvider.type}`);
        return null;
    }

    return {
      provider,
      dbId: dbProvider.id,
      providerConfig: providerConfig || undefined,
      ollamaConfig: ollamaConfig || undefined,
    };
  }

  registerProvider(name: string, provider: LLMProvider): void {
    this.providers.set(name, { provider, dbId: name });
  }

  async getProvider(name: string): Promise<LLMProvider> {
    await this.ensureInitialized();
    const wrapper = this.providers.get(name);
    if (!wrapper) {
      throw new Error(`Provider "${name}" not found. Available providers: ${await this.getAvailableProviders()}`);
    }
    return wrapper.provider;
  }

  async getProviderById(id: string): Promise<ProviderWrapper> {
    await this.ensureInitialized();
    const wrapper = this.providerByDbId.get(id);
    if (!wrapper) {
      throw new Error(`Provider with ID "${id}" not found`);
    }
    return wrapper;
  }

  async getAvailableProviders(): Promise<string[]> {
    await this.ensureInitialized();
    return Array.from(this.providers.keys());
  }

  async getAllAvailableModels(): Promise<Record<string, ModelInfo[]>> {
    await this.ensureInitialized();
    const result: Record<string, ModelInfo[]> = {};
    for (const [name, wrapper] of this.providers) {
      result[name] = wrapper.provider.getAvailableModels();
    }
    return result;
  }

  async chat(providerId: string, params: ChatParams): Promise<ChatResponse> {
    await this.ensureInitialized();
    
    let wrapper = this.providerByDbId.get(providerId);
    if (!wrapper) {
      wrapper = this.providers.get(providerId);
    }
    
    if (!wrapper) {
      throw new Error(`Provider "${providerId}" not found`);
    }
    
    return wrapper.provider.chat(params);
  }

  async *chatStream(providerId: string, params: ChatParams): AsyncIterable<StreamChunk> {
    await this.ensureInitialized();
    
    let wrapper = this.providerByDbId.get(providerId);
    if (!wrapper) {
      wrapper = this.providers.get(providerId);
    }
    
    if (!wrapper) {
      throw new Error(`Provider "${providerId}" not found`);
    }
    
    yield* wrapper.provider.chatStream(params);
  }

  async embed(providerId: string, text: string, model?: string): Promise<number[]> {
    await this.ensureInitialized();
    
    let wrapper = this.providerByDbId.get(providerId);
    if (!wrapper) {
      wrapper = this.providers.get(providerId);
    }
    
    if (!wrapper) {
      throw new Error(`Provider "${providerId}" not found`);
    }
    
    if (!wrapper.provider.embed) {
      throw new Error(`Provider "${providerId}" does not support embedding`);
    }
    return wrapper.provider.embed(text, model);
  }
}

export const llmService = new LLMService();
