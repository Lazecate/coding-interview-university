# LLM 多模型适配层 Spec

## Why
为 Utenon 后端提供统一的 LLM 调用接口，支持多种模型提供商（OpenAI、Anthropic、Ollama、国内模型），使 Agent 层可以灵活切换不同的 LLM 服务，无需关心底层实现差异。支持本地配置可用模型列表，按需过滤，避免拉取所有模型。

## What Changes
- 创建 LLM 统一接口定义（LLMProvider interface）
- 实现模型配置管理（支持指定可用的对话模型和 embedding 模型列表）
- 实现 OpenAI Provider
- 实现 Anthropic Provider
- 实现 Ollama Provider（本地部署）
- 实现国内模型 Provider（智谱云、硅基流动）
- 创建 LLM Service 统一管理多个 Provider
- 创建 LLM 配置管理

## Impact
- Affected specs: 无
- Affected code: 创建 `src/llm/` 目录下的所有文件

## ADDED Requirements

### Requirement: LLM 统一接口
系统 SHALL 提供统一的 LLM 调用接口：

```typescript
interface LLMProvider {
  name: string;
  chat(params: ChatParams): Promise<ChatResponse>;
  chatStream(params: ChatParams): AsyncIterable<StreamChunk>;
  embed?(text: string, model?: string): Promise<number[]>;
  getAvailableModels(): ModelInfo[];
}

interface ChatParams {
  model: string;
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stream?: boolean;
  // Provider 特定参数
  options?: Record<string, unknown>;
}

interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatResponse {
  id: string;
  model: string;
  content: string;
  reasoningContent?: string;  // 思考链内容（支持 thinking 模型）
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

interface StreamChunk {
  id: string;
  delta: string;
  reasoningDelta?: string;
  isFinal: boolean;
}

interface ModelInfo {
  id: string;
  name: string;
  type: 'chat' | 'embedding';
  maxTokens?: number;
  dimensions?: number;  // embedding 模型维度
  supportsThinking?: boolean;
}
```

#### Scenario: 统一接口调用成功
- **WHEN** Agent 调用任意 Provider 的 chat 方法
- **THEN** 返回统一格式的 ChatResponse

### Requirement: 模型配置管理
系统 SHALL 支持本地模型配置管理：
- 每个 Provider 可配置可用的对话模型列表
- 每个 Provider 可配置可用的 embedding 模型列表
- 支持从配置文件加载模型列表
- 调用时验证模型是否在可用列表中

#### Scenario: 模型过滤生效
- **WHEN** Provider 配置了可用模型列表 `['gpt-4o', 'gpt-4o-mini']`
- **THEN** `getAvailableModels()` 只返回配置的模型
- **AND** 调用未配置的模型时返回错误

#### Scenario: 模型配置示例
```yaml
llm:
  openai:
    api_key: ${OPENAI_API_KEY}
    chat_models:
      - id: gpt-4o
        name: GPT-4o
        max_tokens: 128000
      - id: gpt-4o-mini
        name: GPT-4o Mini
        max_tokens: 128000
    embedding_models:
      - id: text-embedding-3-small
        name: Text Embedding 3 Small
        dimensions: 1536
      - id: text-embedding-3-large
        name: Text Embedding 3 Large
        dimensions: 3072
        
  anthropic:
    api_key: ${ANTHROPIC_API_KEY}
    chat_models:
      - id: claude-sonnet-4-20250514
        name: Claude Sonnet 4
        max_tokens: 200000
      - id: claude-3-5-haiku-20241022
        name: Claude 3.5 Haiku
        max_tokens: 200000
        
  ollama:
    base_url: ${OLLAMA_BASE_URL:http://localhost:11434}
    chat_models:
      - id: qwen3-vl:8B
        name: Qwen3 VL 8B
        num_ctx: 4096  # 最大上下文数量
      - id: gpt-oss:20b
        name: GPT OSS 20B
        num_ctx: 8192
      - id: ministral-3:8b
        name: Ministral 3 8B
        num_ctx: 4096
        
  zhipu:
    api_key: ${ZHIPU_API_KEY}
    base_url: https://open.bigmodel.cn/api/paas/v4
    chat_models:
      - id: glm-5
        name: GLM-5
        max_tokens: 65536
        supports_thinking: true
      - id: glm-4-flash
        name: GLM-4 Flash
        max_tokens: 128000
    embedding_models:
      - id: embedding-3
        name: Embedding 3
        dimensions: 2048
        
  siliconflow:
    api_key: ${SILICONFLOW_API_KEY}
    base_url: https://api.siliconflow.cn/v1
    chat_models:
      - id: Pro/zai-org/GLM-4.7
        name: GLM-4.7
        supports_thinking: true
      - id: Qwen/Qwen3-8B
        name: Qwen3 8B
        supports_thinking: true
      - id: deepseek-ai/DeepSeek-V3.2
        name: DeepSeek V3.2
        supports_thinking: true
    embedding_models:
      - id: BAAI/bge-large-zh-v1.5
        name: BGE Large Chinese
        dimensions: 1024
```

### Requirement: OpenAI Provider
系统 SHALL 实现 OpenAI Provider：
- 使用 openai 官方 SDK
- 支持 GPT-4、GPT-4o 等模型
- 支持普通对话和流式输出
- 支持 Embedding 生成

#### Scenario: OpenAI 对话成功
- **WHEN** 调用 OpenAI Provider 的 chat 方法
- **THEN** 返回统一格式的 ChatResponse

### Requirement: Anthropic Provider
系统 SHALL 实现 Anthropic Provider：
- 使用 @anthropic-ai/sdk 官方 SDK
- 支持 Claude 3.5 / Claude 4 系列模型
- 支持普通对话和流式输出
- 适配 Anthropic 特有的消息格式（system 单独参数）

#### Scenario: Anthropic 对话成功
- **WHEN** 调用 Anthropic Provider 的 chat 方法
- **THEN** 正确转换消息格式并返回统一响应

### Requirement: Ollama Provider
系统 SHALL 实现 Ollama Provider：
- 使用 ollama SDK 或 HTTP API
- 支持本地部署的开源模型
- 支持普通对话和流式输出
- **支持 num_ctx 参数**设置最大上下文数量
- 通过 OLLAMA_BASE_URL 连接本地服务

#### Scenario: Ollama 本地模型调用成功
- **WHEN** 调用 Ollama Provider 的 chat 方法
- **THEN** 正确传递 num_ctx 等参数并返回响应

#### Scenario: Ollama 参数配置
```typescript
// Ollama 特定参数
options: {
  num_ctx: 4096,      // 最大上下文数量
  temperature: 0.7,
  top_p: 0.9,
}
```

### Requirement: 智谱云 Provider
系统 SHALL 实现智谱云 Provider：
- API 端点: `https://open.bigmodel.cn/api/paas/v4/chat/completions`
- 兼容 OpenAI 格式，可使用 OpenAI SDK 或直接 HTTP 调用
- 支持 thinking 模式（GLM-5）
- 支持 Embedding 生成

#### Scenario: 智谱云对话成功
- **WHEN** 调用智谱云 Provider 的 chat 方法
- **THEN** 正确处理 API 请求并返回响应

#### Scenario: 智谱云 Thinking 模式
```typescript
// 启用思考模式
const response = await provider.chat({
  model: 'glm-5',
  messages: [...],
  options: {
    thinking: { type: 'enabled' }
  }
});
// response.reasoningContent 包含思考过程
```

### Requirement: 硅基流动 Provider
系统 SHALL 实现硅基流动 Provider：
- API 端点: `https://api.siliconflow.cn/v1/chat/completions`
- 完全兼容 OpenAI 格式，可复用 OpenAI SDK
- 支持 thinking 模式（enable_thinking, thinking_budget 参数）
- 支持 Embedding 生成

#### Scenario: 硅基流动对话成功
- **WHEN** 调用硅基流动 Provider 的 chat 方法
- **THEN** 正确处理请求并返回响应

#### Scenario: 硅基流动 Thinking 模式
```typescript
// 启用思考模式
const response = await provider.chat({
  model: 'Pro/zai-org/GLM-4.7',
  messages: [...],
  options: {
    enable_thinking: true,
    thinking_budget: 4096  // 思考链最大 token 数
  }
});
// response.reasoningContent 包含思考过程
```

### Requirement: LLM Service
系统 SHALL 提供 LLM Service：
- 统一管理多个 Provider 实例
- 根据配置选择对应的 Provider
- 支持运行时切换 Provider
- 提供获取所有可用模型的方法

#### Scenario: 根据配置选择 Provider
- **WHEN** LLM Service 接收到请求
- **THEN** 根据 provider 名称选择对应的 Provider 执行

### Requirement: 错误处理
系统 SHALL 提供完善的错误处理：
- API 密钥无效
- 请求超时
- 模型不可用
- 速率限制
- 模型不在可用列表中

#### Scenario: 错误处理正确
- **WHEN** LLM 调用发生错误
- **THEN** 返回统一的错误格式，包含错误类型和详细信息

### Requirement: 配置管理
系统 SHALL 支持 LLM 配置管理：
- 从环境变量读取 API 密钥
- 支持每个 Provider 的独立配置
- 支持模型参数配置（temperature、max_tokens 等）
- 支持可用模型列表配置

#### Scenario: 配置加载成功
- **WHEN** 应用启动时
- **THEN** 自动加载所有配置的 Provider 和模型列表
