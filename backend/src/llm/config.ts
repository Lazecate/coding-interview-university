import type { ProviderConfig, ModelInfo } from './types.js';
import {
  OPENAI_MODELS,
  OPENAI_EMBEDDING_MODELS,
  ANTHROPIC_MODELS,
  OLLAMA_MODELS,
  ZHIPU_MODELS,
  ZHIPU_EMBEDDING_MODELS,
  SILICONFLOW_MODELS,
  SILICONFLOW_EMBEDDING_MODELS,
  BAILIAN_MODELS,
  BAILIAN_EMBEDDING_MODELS,
} from './models.config.js';

/**
 * 从环境变量获取配置值，支持默认值
 */
function getEnv(key: string, defaultValue?: string): string | undefined {
  return process.env[key] || defaultValue;
}

/**
 * OpenAI Provider 配置
 */
export function getOpenAIConfig(): ProviderConfig {
  return {
    apiKey: getEnv('OPENAI_API_KEY'),
    chatModels: OPENAI_MODELS,
    embeddingModels: OPENAI_EMBEDDING_MODELS,
  };
}

/**
 * Anthropic Provider 配置
 */
export function getAnthropicConfig(): ProviderConfig {
  return {
    apiKey: getEnv('ANTHROPIC_API_KEY'),
    chatModels: ANTHROPIC_MODELS,
  };
}

/**
 * Ollama Provider 配置
 */
export function getOllamaConfig(): ProviderConfig {
  return {
    baseUrl: getEnv('OLLAMA_BASE_URL', 'http://localhost:11434'),
    chatModels: OLLAMA_MODELS,
  };
}

/**
 * 智谱云 Provider 配置
 */
export function getZhipuConfig(): ProviderConfig {
  return {
    apiKey: getEnv('ZHIPU_API_KEY'),
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    chatModels: ZHIPU_MODELS,
    embeddingModels: ZHIPU_EMBEDDING_MODELS,
  };
}

/**
 * 硅基流动 Provider 配置
 */
export function getSiliconFlowConfig(): ProviderConfig {
  return {
    apiKey: getEnv('SILICONFLOW_API_KEY'),
    baseUrl: 'https://api.siliconflow.cn/v1',
    chatModels: SILICONFLOW_MODELS,
    embeddingModels: SILICONFLOW_EMBEDDING_MODELS,
  };
}

/**
 * 阿里云百炼 Provider 配置
 */
export function getBailianConfig(): ProviderConfig {
  return {
    apiKey: getEnv('BAILIAN_API_KEY'),
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    chatModels: BAILIAN_MODELS,
    embeddingModels: BAILIAN_EMBEDDING_MODELS,
  };
}

/**
 * 所有 Provider 配置
 */
export function getAllProviderConfigs(): Record<string, ProviderConfig> {
  return {
    openai: getOpenAIConfig(),
    anthropic: getAnthropicConfig(),
    ollama: getOllamaConfig(),
    zhipu: getZhipuConfig(),
    siliconflow: getSiliconFlowConfig(),
    bailian: getBailianConfig(),
  };
}

/**
 * 验证模型是否在可用列表中
 */
export function validateModel(
  modelId: string,
  models: ModelInfo[]
): ModelInfo | undefined {
  return models.find((m) => m.id === modelId);
}

/**
 * 获取模型信息
 */
export function getModelInfo(
  modelId: string,
  chatModels: ModelInfo[],
  embeddingModels?: ModelInfo[]
): ModelInfo | undefined {
  return (
    validateModel(modelId, chatModels) ||
    (embeddingModels ? validateModel(modelId, embeddingModels) : undefined)
  );
}
