import type { ModelInfo } from './types.js';

/**
 * OpenAI 可用模型列表
 */
export const OPENAI_MODELS: ModelInfo[] = [
  {
    id: 'gpt-4o',
    name: 'GPT-4o',
    type: 'chat',
    maxTokens: 128000,
  },
  {
    id: 'gpt-4o-mini',
    name: 'GPT-4o Mini',
    type: 'chat',
    maxTokens: 128000,
  },
];

/**
 * OpenAI Embedding 模型列表
 */
export const OPENAI_EMBEDDING_MODELS: ModelInfo[] = [
  {
    id: 'text-embedding-3-small',
    name: 'Text Embedding 3 Small',
    type: 'embedding',
    dimensions: 1536,
  },
  {
    id: 'text-embedding-3-large',
    name: 'Text Embedding 3 Large',
    type: 'embedding',
    dimensions: 3072,
  },
];

/**
 * Anthropic 可用模型列表
 */
export const ANTHROPIC_MODELS: ModelInfo[] = [
  {
    id: 'claude-sonnet-4-20250514',
    name: 'Claude Sonnet 4',
    type: 'chat',
    maxTokens: 200000,
  },
  {
    id: 'claude-3-5-haiku-20241022',
    name: 'Claude 3.5 Haiku',
    type: 'chat',
    maxTokens: 200000,
  },
];

/**
 * Ollama 可用模型列表
 */
export const OLLAMA_MODELS: ModelInfo[] = [
  {
    id: 'qwen3-vl:8B',
    name: 'Qwen3 VL 8B',
    type: 'chat',
    numCtx: 4096,
  },
  {
    id: 'gpt-oss:20b',
    name: 'GPT OSS 20B',
    type: 'chat',
    numCtx: 8192,
  },
  {
    id: 'ministral-3:8b',
    name: 'Ministral 3 8B',
    type: 'chat',
    numCtx: 32768,
  },
];

/**
 * 智谱云可用模型列表
 */
export const ZHIPU_MODELS: ModelInfo[] = [
  {
    id: 'glm-5',
    name: 'GLM-5',
    type: 'chat',
    maxTokens: 65536,
    supportsThinking: true,
  },
  {
    id: 'glm-4-flash',
    name: 'GLM-4 Flash',
    type: 'chat',
    maxTokens: 128000,
  },
];

/**
 * 智谱云 Embedding 模型列表
 */
export const ZHIPU_EMBEDDING_MODELS: ModelInfo[] = [
  {
    id: 'embedding-3',
    name: 'Embedding 3',
    type: 'embedding',
    dimensions: 2048,
  },
];

/**
 * 硅基流动可用模型列表
 */
export const SILICONFLOW_MODELS: ModelInfo[] = [
  {
    id: 'Pro/zai-org/GLM-4.7',
    name: 'GLM-4.7',
    type: 'chat',
    supportsThinking: true,
  },
  {
    id: 'Qwen/Qwen3-8B',
    name: 'Qwen3 8B',
    type: 'chat',
    supportsThinking: true,
  },
  {
    id: 'deepseek-ai/DeepSeek-V3.2',
    name: 'DeepSeek V3.2',
    type: 'chat',
    supportsThinking: true,
  },
];

/**
 * 硅基流动 Embedding 模型列表
 */
export const SILICONFLOW_EMBEDDING_MODELS: ModelInfo[] = [
  {
    id: 'BAAI/bge-large-zh-v1.5',
    name: 'BGE Large Chinese',
    type: 'embedding',
    dimensions: 1024,
  },
];

/**
 * 阿里云百炼可用模型列表
 */
export const BAILIAN_MODELS: ModelInfo[] = [
  {
    id: 'qwen-max',
    name: '通义千问 Max',
    type: 'chat',
    maxTokens: 32768,
    supportsThinking: true,
  },
  {
    id: 'qwen-plus',
    name: '通义千问 Plus',
    type: 'chat',
    maxTokens: 131072,
    supportsThinking: true,
  },
  {
    id: 'qwen-turbo',
    name: '通义千问 Turbo',
    type: 'chat',
    maxTokens: 131072,
  },
  {
    id: 'qwen-coder-plus',
    name: '通义千问 Coder Plus',
    type: 'chat',
    maxTokens: 131072,
  },
];

/**
 * 阿里云百炼 Embedding 模型列表
 */
export const BAILIAN_EMBEDDING_MODELS: ModelInfo[] = [
  {
    id: 'text-embedding-v3',
    name: 'Text Embedding V3',
    type: 'embedding',
    dimensions: 1024,
  },
  {
    id: 'text-embedding-v2',
    name: 'Text Embedding V2',
    type: 'embedding',
    dimensions: 1536,
  },
];
