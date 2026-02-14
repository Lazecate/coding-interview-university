# Tasks

- [x] Task 1: 创建 LLM 类型定义
  - [x] SubTask 1.1: 创建 src/llm/types.ts - 定义统一接口类型
  - [x] SubTask 1.2: 定义 ChatParams、ChatResponse、StreamChunk 类型
  - [x] SubTask 1.3: 定义 LLMProvider 接口（包含 getAvailableModels）
  - [x] SubTask 1.4: 定义 ModelInfo 类型（对话模型和 embedding 模型）
  - [x] SubTask 1.5: 定义错误类型

- [x] Task 2: 创建模型配置管理
  - [x] SubTask 2.1: 创建 src/llm/models.config.ts - 模型配置定义
  - [x] SubTask 2.2: 定义各 Provider 的默认可用模型列表
  - [x] SubTask 2.3: 创建 src/llm/config.ts - Provider 配置管理
  - [x] SubTask 2.4: 实现模型列表加载和验证逻辑

- [x] Task 3: 创建基础 Provider 抽象类
  - [x] SubTask 3.1: 创建 src/llm/base.provider.ts
  - [x] SubTask 3.2: 实现通用错误处理逻辑
  - [x] SubTask 3.3: 实现通用重试逻辑
  - [x] SubTask 3.4: 实现模型可用性验证逻辑

- [x] Task 4: 实现 OpenAI Provider（优先级 1）
  - [x] SubTask 4.1: 安装 openai SDK 依赖
  - [x] SubTask 4.2: 创建 src/llm/providers/openai.provider.ts
  - [x] SubTask 4.3: 实现 chat 方法
  - [x] SubTask 4.4: 实现 chatStream 方法
  - [x] SubTask 4.5: 实现 embed 方法
  - [x] SubTask 4.6: 实现 getAvailableModels 方法

- [x] Task 5: 实现 Anthropic Provider（优先级 2）
  - [x] SubTask 5.1: 安装 @anthropic-ai/sdk 依赖
  - [x] SubTask 5.2: 创建 src/llm/providers/anthropic.provider.ts
  - [x] SubTask 5.3: 实现 chat 方法（适配 Anthropic 消息格式）
  - [x] SubTask 5.4: 实现 chatStream 方法
  - [x] SubTask 5.5: 实现 getAvailableModels 方法

- [x] Task 6: 实现 Ollama Provider（优先级 3）
  - [x] SubTask 6.1: 安装 ollama SDK 依赖
  - [x] SubTask 6.2: 创建 src/llm/providers/ollama.provider.ts
  - [x] SubTask 6.3: 实现 chat 方法
  - [x] SubTask 6.4: 实现 chatStream 方法
  - [x] SubTask 6.5: 实现 embed 方法
  - [x] SubTask 6.6: 实现 getAvailableModels 方法

- [x] Task 7: 实现智谱云 Provider（优先级 4）
  - [x] SubTask 7.1: 创建 src/llm/providers/zhipu.provider.ts
  - [x] SubTask 7.2: 实现 chat 方法
  - [x] SubTask 7.3: 实现 chatStream 方法
  - [x] SubTask 7.4: 实现 embed 方法
  - [x] SubTask 7.5: 实现 getAvailableModels 方法

- [x] Task 8: 实现硅基流动 Provider（优先级 5）
  - [x] SubTask 8.1: 创建 src/llm/providers/siliconflow.provider.ts
  - [x] SubTask 8.2: 实现 chat 方法
  - [x] SubTask 8.3: 实现 chatStream 方法
  - [x] SubTask 8.4: 实现 embed 方法
  - [x] SubTask 8.5: 实现 getAvailableModels 方法

- [x] Task 9: 创建 LLM Service
  - [x] SubTask 9.1: 创建 src/llm/llm.service.ts
  - [x] SubTask 9.2: 实现 Provider 注册和管理
  - [x] SubTask 9.3: 实现 getProvider 方法
  - [x] SubTask 9.4: 实现 chat 和 chatStream 便捷方法
  - [x] SubTask 9.5: 实现 getAllAvailableModels 方法

- [x] Task 10: 创建入口文件和更新配置
  - [x] SubTask 10.1: 创建 src/llm/index.ts - 统一导出
  - [x] SubTask 10.2: 更新 .env.example 添加 LLM 相关环境变量

- [x] Task 11: 验证测试
  - [x] SubTask 11.1: TypeScript 编译验证
  - [x] SubTask 11.2: ESLint 检查
  - [x] SubTask 11.3: 测试模型列表过滤功能
  - [x] SubTask 11.4: 测试至少一个 Provider 调用

# Task Dependencies
- [Task 2] depends on [Task 1]
- [Task 3] depends on [Task 2]
- [Task 4] depends on [Task 3]
- [Task 5] depends on [Task 3]
- [Task 6] depends on [Task 3]
- [Task 7] depends on [Task 3]
- [Task 8] depends on [Task 3]
- [Task 9] depends on [Task 4, Task 5, Task 6, Task 7, Task 8]
- [Task 10] depends on [Task 9]
- [Task 11] depends on [Task 10]
