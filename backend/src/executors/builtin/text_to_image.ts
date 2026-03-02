import type { BuiltinToolFunction } from '../../models/tool.types.js';

/**
 * 百炼文生图API响应类型
 */
interface BailianImageResponse {
  output?: {
    results?: Array<{
      url?: string;
      code?: string;
      message?: string;
    }>;
    task_id?: string;
    task_status?: string;
  };
  request_id?: string;
}

/**
 * 支持的模型类型 - 基于用户百炼控制台可用模型
 */
type ModelType = 
  | 'wan2.6-t2i' 
  | 'qwen-image-max'
  | 'qwen-image-plus-2026-01-09'
  | 'z-image-turbo'
  | 'wan2.6-t2v'
  | 'wan2.6-i2v'
  | 'wan2.6-i2v-flash';

/**
 * API端点类型
 */
type ApiEndpoint = 'text2image' | 'sync-text2image' | 'image-generation';

/**
 * 模型配置映射
 */
interface ModelConfig {
  modelId: string;
  description: string;
  quality: 'fast' | 'standard' | 'high' | 'ultra';
  type: 'text2image' | 'text2video' | 'image2video';
  endpoint: ApiEndpoint;
}

/**
 * 模型配置表
 * 基于用户百炼控制台可用模型列表
 */
const MODEL_CONFIGS: Record<string, ModelConfig> = {
  // 万相2.6文生图 - 通用文生图
  'wan2.6-t2i': {
    modelId: 'wanx2.1-t2i-turbo',
    description: '万相2.6文生图 - 通用场景，平衡质量与速度',
    quality: 'standard',
    type: 'text2image',
    endpoint: 'text2image'
  },
  // 千问图像Plus - 高质量图像生成
  'qwen-image-plus': {
    modelId: 'qwen-image-plus',
    description: '千问图像Plus - 高质量图像生成，擅长渲染复杂中英文文本',
    quality: 'high',
    type: 'text2image',
    endpoint: 'text2image'
  },
  // 千问图像Max - 最高质量图像生成（使用同步调用）
  'qwen-image-max': {
    modelId: 'qwen-image-max',
    description: '千问图像Max - 最高质量图像生成，细节最丰富',
    quality: 'ultra',
    type: 'text2image',
    endpoint: 'sync-text2image'
  },
  // 千问图像Plus 2026-01-09版本（使用同步调用）
  'qwen-image-plus-2026-01-09': {
    modelId: 'qwen-image-plus-2026-01-09',
    description: '千问图像Plus 2026-01-09版本',
    quality: 'high',
    type: 'text2image',
    endpoint: 'sync-text2image'
  },
  // Z-Image Turbo - 快速生成（使用同步调用）
  'z-image-turbo': {
    modelId: 'z-image-turbo',
    description: 'Z-Image Turbo - 快速生成，适合简单场景',
    quality: 'fast',
    type: 'text2image',
    endpoint: 'sync-text2image'
  },
  // 万相2.6文生视频
  'wan2.6-t2v': {
    modelId: 'wanx2.1-t2v',
    description: '万相2.6文生视频 - 根据文本生成视频',
    quality: 'standard',
    type: 'text2video',
    endpoint: 'text2image'
  },
  // 万相2.6图生视频
  'wan2.6-i2v': {
    modelId: 'wanx2.1-i2v',
    description: '万相2.6图生视频 - 根据图片生成视频',
    quality: 'standard',
    type: 'image2video',
    endpoint: 'text2image'
  },
  // 万相2.6图生视频Flash - 快速版本
  'wan2.6-i2v-flash': {
    modelId: 'wanx2.1-i2v-flash',
    description: '万相2.6图生视频Flash - 快速生成视频',
    quality: 'fast',
    type: 'image2video',
    endpoint: 'text2image'
  }
};

/**
 * 根据提示词和参数智能选择模型
 * @param prompt 用户输入的提示词
 * @param preferredQuality 用户偏好的质量级别
 * @returns 选择的模型名称
 */
function selectModel(prompt: string, preferredQuality?: string): ModelType {
  const lowerPrompt = prompt.toLowerCase();

  // 如果用户指定了质量偏好
  if (preferredQuality) {
    switch (preferredQuality) {
      case 'fast':
      case 'quick':
      case 'speed':
        return 'z-image-turbo';
      case 'high':
      case 'quality':
      case 'ultra':
        return 'qwen-image-max';
      case 'standard':
      default:
        return 'wan2.6-t2i';
    }
  }

  // 根据提示词关键词判断
  const highQualityKeywords = [
    '高清', '高质量', '写实', '照片', '摄影', '真实',
    'hd', 'high quality', 'realistic', 'photo', 'photography', 'real',
    '细节丰富', '超清', '4k', '精致', 'masterpiece', 'best quality'
  ];

  const isHighQuality = highQualityKeywords.some(keyword => lowerPrompt.includes(keyword));

  if (isHighQuality) {
    return 'qwen-image-max';
  }

  return 'wan2.6-t2i';
}

/**
 * 获取模型配置
 * @param model 模型名称
 * @returns 模型配置
 */
function getModelConfig(model: string): ModelConfig {
  return MODEL_CONFIGS[model] || MODEL_CONFIGS['wan2.6-t2i'];
}

/**
 * 调用百炼文生图API (text2image端点)
 * @param prompt 图像生成提示词
 * @param modelConfig 模型配置
 * @param apiKey API密钥
 * @param size 图像尺寸
 * @param seed 随机种子
 * @param negativePrompt 负面提示词
 * @returns API响应
 */
async function callBailianImageAPI(
  prompt: string,
  modelConfig: ModelConfig,
  apiKey: string,
  size?: string,
  seed?: number,
  negativePrompt?: string
): Promise<BailianImageResponse> {
  const apiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis';

  const requestBody: Record<string, unknown> = {
    model: modelConfig.modelId,
    input: {
      prompt: prompt
    },
    parameters: {}
  };

  // 添加可选参数
  if (size) {
    (requestBody.parameters as Record<string, unknown>).size = size;
  }
  if (seed !== undefined) {
    (requestBody.parameters as Record<string, unknown>).seed = seed;
  }
  if (negativePrompt) {
    (requestBody.parameters as Record<string, unknown>).negative_prompt = negativePrompt;
  }

  console.log(`[TextToImage] API请求:`, {
    url: apiUrl,
    model: modelConfig.modelId,
    quality: modelConfig.quality,
    size: size || 'default',
    seed: seed || 'random',
    hasNegativePrompt: !!negativePrompt
  });

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'X-DashScope-Async': 'enable'
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API请求失败: ${response.status} - ${errorText}`);
  }

  return await response.json() as BailianImageResponse;
}

/**
 * 百炼同步文生图API响应类型 (multimodal-generation端点)
 */
interface SyncImageResponse {
  output?: {
    choices?: Array<{
      finish_reason?: string;
      message?: {
        role?: string;
        content?: Array<{
          image?: string;
          text?: string;
        }>;
      };
    }>;
  };
  request_id?: string;
}

/**
 * 调用百炼同步文生图API (multimodal-generation端点)
 * @param prompt 图像生成提示词
 * @param modelConfig 模型配置
 * @param apiKey API密钥
 * @param size 图像尺寸
 * @param seed 随机种子
 * @param negativePrompt 负面提示词
 * @returns API响应
 */
async function callSyncImageAPI(
  prompt: string,
  modelConfig: ModelConfig,
  apiKey: string,
  size?: string,
  seed?: number,
  negativePrompt?: string
): Promise<SyncImageResponse> {
  const apiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';

  // multimodal-generation端点使用messages格式
  const requestBody: Record<string, unknown> = {
    model: modelConfig.modelId,
    input: {
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: prompt
            }
          ]
        }
      ]
    },
    parameters: {}
  };

  // 添加可选参数
  if (size) {
    (requestBody.parameters as Record<string, unknown>).size = size;
  }
  if (seed !== undefined) {
    (requestBody.parameters as Record<string, unknown>).seed = seed;
  }
  if (negativePrompt) {
    (requestBody.parameters as Record<string, unknown>).negative_prompt = negativePrompt;
  }

  console.log(`[TextToImage] 同步API请求:`, {
    url: apiUrl,
    model: modelConfig.modelId,
    quality: modelConfig.quality,
    size: size || 'default',
    seed: seed || 'random',
    hasNegativePrompt: !!negativePrompt
  });

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API请求失败: ${response.status} - ${errorText}`);
  }

  return await response.json() as SyncImageResponse;
}

/**
 * 百炼image-generation API响应类型
 */
interface ImageGenerationResponse {
  output?: {
    image_url?: string;
    code?: string;
    message?: string;
  };
  request_id?: string;
}

/**
 * 调用百炼图像生成API (image-generation端点)
 * @param prompt 图像生成提示词
 * @param modelConfig 模型配置
 * @param apiKey API密钥
 * @param size 图像尺寸
 * @param seed 随机种子
 * @param negativePrompt 负面提示词
 * @returns API响应
 */
async function callImageGenerationAPI(
  prompt: string,
  modelConfig: ModelConfig,
  apiKey: string,
  size?: string,
  seed?: number,
  negativePrompt?: string
): Promise<ImageGenerationResponse> {
  const apiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/image-generation/generation';

  const requestBody: Record<string, unknown> = {
    model: modelConfig.modelId,
    input: {
      prompt: prompt
    },
    parameters: {}
  };

  // 添加可选参数
  if (size) {
    (requestBody.parameters as Record<string, unknown>).size = size;
  }
  if (seed !== undefined) {
    (requestBody.parameters as Record<string, unknown>).seed = seed;
  }
  if (negativePrompt) {
    (requestBody.parameters as Record<string, unknown>).negative_prompt = negativePrompt;
  }

  console.log(`[TextToImage] Image-Generation API请求:`, {
    url: apiUrl,
    model: modelConfig.modelId,
    quality: modelConfig.quality,
    size: size || 'default',
    seed: seed || 'random',
    hasNegativePrompt: !!negativePrompt
  });

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API请求失败: ${response.status} - ${errorText}`);
  }

  return await response.json() as ImageGenerationResponse;
}

/**
 * 查询异步任务结果
 * @param taskId 任务ID
 * @param apiKey API密钥
 * @returns 任务结果
 */
async function queryTaskResult(taskId: string, apiKey: string): Promise<BailianImageResponse> {
  const apiUrl = `https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`;

  const response = await fetch(apiUrl, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${apiKey}`
    }
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`查询任务失败: ${response.status} - ${errorText}`);
  }

  return await response.json() as BailianImageResponse;
}

/**
 * 等待任务完成
 * @param taskId 任务ID
 * @param apiKey API密钥
 * @param maxAttempts 最大尝试次数
 * @param interval 轮询间隔（毫秒）
 * @returns 任务结果
 */
async function waitForTaskCompletion(
  taskId: string,
  apiKey: string,
  maxAttempts: number = 60,
  interval: number = 2000
): Promise<BailianImageResponse> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const result = await queryTaskResult(taskId, apiKey);
    const status = result.output?.task_status;

    console.log(`[TextToImage] 任务状态检查 (${attempt + 1}/${maxAttempts}): ${status}`);

    if (status === 'SUCCEEDED') {
      return result;
    }

    if (status === 'FAILED') {
      throw new Error(`图像生成任务失败: ${result.output?.results?.[0]?.message || '未知错误'}`);
    }

    await new Promise(resolve => setTimeout(resolve, interval));
  }

  throw new Error('图像生成任务超时');
}

/**
 * 文本生成图像工具函数
 * 支持用户百炼控制台可用的模型
 */
export const textToImage: BuiltinToolFunction = async (input) => {
  const startTime = Date.now();

  const {
    prompt,
    model: userModel,
    quality,
    size,
    negative_prompt,
    seed,
    n = 1
  } = input as {
    prompt: string;
    model?: ModelType | 'auto';
    quality?: 'fast' | 'standard' | 'high';
    size?: string;
    negative_prompt?: string;
    seed?: number;
    n?: number;
  };

  console.log(`[TextToImage] 开始执行:`, {
    prompt: prompt?.substring(0, 50) + (prompt?.length > 50 ? '...' : ''),
    userModel,
    quality,
    size,
    hasNegativePrompt: !!negative_prompt,
    seed,
    n
  });

  // 验证必需参数
  if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
    console.error('[TextToImage] 缺少或无效的 prompt 参数');
    return {
      success: false,
      error: 'prompt 是必需参数，且不能为空字符串'
    };
  }

  // 获取API密钥
  const apiKey = process.env.BAILIAN_API_KEY;
  if (!apiKey) {
    console.error('[TextToImage] 未配置 BAILIAN_API_KEY 环境变量');
    return {
      success: false,
      error: '未配置 BAILIAN_API_KEY 环境变量，请先配置阿里云百炼API密钥'
    };
  }

  try {
    // 选择模型
    let selectedModel: ModelType;

    if (userModel && userModel !== 'auto') {
      selectedModel = userModel;
    } else {
      selectedModel = selectModel(prompt, quality);
    }

    // 获取模型配置
    const modelConfig = getModelConfig(selectedModel);

    console.log(`[TextToImage] 使用模型: ${selectedModel} (${modelConfig.modelId})`);
    console.log(`[TextToImage] 模型描述: ${modelConfig.description}`);
    console.log(`[TextToImage] 质量级别: ${modelConfig.quality}`);
    console.log(`[TextToImage] API端点: ${modelConfig.endpoint}`);

    let imageUrls: string[] = [];
    let taskId: string | undefined;
    let requestId: string | undefined;

    // 根据端点类型调用不同的API
    if (modelConfig.endpoint === 'image-generation') {
      // 使用image-generation端点（同步返回结果）
      console.log(`[TextToImage] 调用Image-Generation API生成图像...`);
      const response = await callImageGenerationAPI(
        prompt.trim(),
        modelConfig,
        apiKey,
        size,
        seed,
        negative_prompt
      );

      requestId = response.request_id;

      if (response.output?.image_url) {
        imageUrls = [response.output.image_url];
      } else if (response.output?.code) {
        throw new Error(`图像生成失败: ${response.output.message || response.output.code}`);
      } else {
        throw new Error('API未返回图像URL');
      }

      console.log(`[TextToImage] 图像生成成功, requestId: ${requestId}`);
    } else if (modelConfig.endpoint === 'sync-text2image') {
      // 使用同步text2image端点（multimodal-generation端点）
      console.log(`[TextToImage] 调用同步Text2Image API生成图像...`);
      const response = await callSyncImageAPI(
        prompt.trim(),
        modelConfig,
        apiKey,
        size,
        seed,
        negative_prompt
      );

      requestId = response.request_id;

      // 解析multimodal-generation端点的响应格式
      const choices = response.output?.choices;
      if (choices && choices.length > 0) {
        const content = choices[0].message?.content;
        if (content && content.length > 0) {
          const imageUrl = content[0].image;
          if (imageUrl) {
            imageUrls = [imageUrl];
          }
        }
      }

      if (imageUrls.length === 0) {
        throw new Error('API未返回图像URL');
      }

      console.log(`[TextToImage] 图像生成成功, requestId: ${requestId}`);
    } else {
      // 使用text2image端点（异步任务）
      console.log(`[TextToImage] 调用异步Text2Image API生成图像...`);
      const submitResponse = await callBailianImageAPI(
        prompt.trim(),
        modelConfig,
        apiKey,
        size,
        seed,
        negative_prompt
      );

      taskId = submitResponse.output?.task_id;
      requestId = submitResponse.request_id;

      if (!taskId) {
        throw new Error('API未返回任务ID');
      }

      console.log(`[TextToImage] 任务已提交, taskId: ${taskId}, requestId: ${requestId}`);

      // 等待任务完成
      const result = await waitForTaskCompletion(taskId, apiKey);

      // 提取生成的图像URL
      const results = result.output?.results || [];
      imageUrls = results
        .map(r => r.url)
        .filter((url): url is string => !!url);

      if (imageUrls.length === 0) {
        throw new Error('图像生成成功但未返回URL');
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[TextToImage] 图像生成成功, 耗时: ${duration}ms, 生成 ${imageUrls.length} 张图像`);

    return {
      success: true,
      data: {
        images: imageUrls,
        model: selectedModel,
        modelId: modelConfig.modelId,
        quality: modelConfig.quality,
        description: modelConfig.description,
        prompt: prompt.trim(),
        size: size || '1024*1024',
        taskId: taskId,
        requestId: requestId
      },
      _meta: {
        duration,
        imageCount: imageUrls.length
      }
    };

  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : '图像生成失败';

    console.error(`[TextToImage] 执行失败, 耗时: ${duration}ms:`, error);

    return {
      success: false,
      error: errorMessage
    };
  }
};
