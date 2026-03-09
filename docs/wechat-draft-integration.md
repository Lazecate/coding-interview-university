# 微信公众号草稿箱发布功能设计文档

## 一、概述

### 1.1 目标

为 Utenon 平台添加微信公众号草稿箱发布功能，使 Agent 生成的文本内容能够自动发布到微信公众号后台草稿箱，支持多种文章样式模板。

### 1.2 功能范围

- 支持将 Agent 生成的文本发布到微信公众号草稿箱
- 支持同步和异步两种执行模式
- 支持多种文章样式模板
- 支持固定封面图片
- 融入 Worker/Task 任务管理体系

### 1.3 技术约束

- 微信公众号 API 需要配置 IP 白名单
- Access Token 有效期 2 小时，需要缓存管理
- 文章内容需要转换为微信支持的富文本 HTML 格式

---

## 二、架构设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Utenon 平台                                │
├─────────────────────────────────────────────────────────────────────┤
│  前端                                                                │
│  ├── Agent 配置页面 - 添加微信公众号配置项                             │
│  └── 样式预览组件 - 预览文章效果                                       │
├─────────────────────────────────────────────────────────────────────┤
│  后端                                                                │
│  ├── 数据库                                                          │
│  │   └── Agent 表 - 添加微信配置字段                                   │
│  ├── 连接器                                                          │
│  │   └── wechat/ - 微信 API 客户端封装                                │
│  ├── 任务队列 (BullMQ + Redis)                                        │
│  │   └── wechat_draft 任务类型                                        │
│  ├── Worker 处理器                                                   │
│  │   └── wechat.handler.ts - 微信草稿发布处理器                        │
│  ├── 内置工具                                                        │
│  │   └── wechat-publish-draft - 同步/异步调用                         │
│  └── 内容格式化                                                       │
│       └── wechat-formatter.ts - Markdown 转 微信 HTML                │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 IP 白名单解决方案

采用**云服务器代理**方案：

```
┌─────────────┐     ┌─────────────────┐     ┌───────────────┐
│  本地 Mac   │ ──▶ │  云服务器(代理)  │ ──▶ │  微信 API     │
│  动态 IP    │     │  固定 IP        │     │  白名单验证   │
└─────────────┘     └─────────────────┘     └───────────────┘
```

**云服务器代理配置示例（Nginx）：**

```nginx
# /etc/nginx/conf.d/wechat-proxy.conf
server {
    listen 443 ssl;
    server_name wechat-proxy.example.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location /wechat/ {
        proxy_pass https://api.weixin.qq.com/;
        proxy_ssl_server_name on;
        proxy_set_header Host api.weixin.qq.com;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

**后端配置：**

```typescript
// 通过环境变量控制是否使用代理
const WECHAT_API_BASE = process.env.WECHAT_PROXY_URL 
  ? `${process.env.WECHAT_PROXY_URL}/wechat`
  : 'https://api.weixin.qq.com';
```

---

## 三、数据模型设计

### 3.1 数据库字段扩展

在 `Agent` 表中添加微信公众号配置字段：

```prisma
model Agent {
  // ... 现有字段

  // 微信公众号配置
  wechatAppId        String?   // 微信公众号 AppID
  wechatAppSecret    String?   // 微信公众号 AppSecret
  wechatEnabled      Boolean   @default(false)  // 是否启用微信发布
  wechatThumbMediaId String?   // 默认封面图的 media_id
  wechatDefaultStyle String?   @default("koala")  // 默认样式模板名称
}
```

### 3.2 任务数据类型

新增 `WechatDraftTaskData` 类型：

```typescript
/**
 * 微信草稿发布任务数据
 */
export interface WechatDraftTaskData {
  taskType: 'wechat_draft';
  agentId: string;
  sessionId?: string;

  // 文章内容
  title: string;           // 文章标题
  content: string;         // 文章内容（Markdown 或纯文本）
  author?: string;         // 作者
  digest?: string;         // 摘要

  // 样式配置
  style?: string;          // 样式模板名称（koala, classic, minimal 等）

  // 封面配置
  thumbMediaId?: string;   // 封面 media_id（可选，不传则使用 Agent 默认封面）

  // 微信配置（从 Agent 获取）
  wechatConfig: {
    appId: string;
    appSecret: string;
    defaultThumbMediaId?: string;
    defaultStyle?: string;
  };
}
```

---

## 四、核心模块设计

### 4.1 微信客户端模块

目录结构：

```
backend/src/connectors/wechat/
├── client.ts       # 微信 API 客户端
├── types.ts        # 类型定义
├── token-cache.ts  # Access Token 缓存（Redis）
└── index.ts        # 导出入口
```

#### 4.1.1 类型定义 (types.ts)

```typescript
/**
 * 微信公众号配置
 */
export interface WechatConfig {
  appId: string;
  appSecret: string;
}

/**
 * Access Token 缓存数据
 */
export interface TokenCacheData {
  accessToken: string;
  expiresAt: number;  // 过期时间戳
}

/**
 * 草稿文章数据
 */
export interface DraftArticle {
  title: string;
  content: string;        // HTML 格式内容
  author?: string;
  digest?: string;
  thumb_media_id: string;
  need_open_comment?: number;
  only_fans_can_comment?: number;
}

/**
 * 草稿创建响应
 */
export interface DraftResponse {
  success: boolean;
  media_id?: string;      // 草稿 media_id
  error?: string;
}

/**
 * 图片上传响应
 */
export interface ImageUploadResponse {
  success: boolean;
  media_id?: string;
  url?: string;
  error?: string;
}
```

#### 4.1.2 Token 缓存 (token-cache.ts)

```typescript
import { Redis } from 'ioredis';
import { redis } from '../../config/redis.js';
import type { TokenCacheData } from './types.js';

const TOKEN_PREFIX = 'wechat:token:';
const TOKEN_EXPIRE_BUFFER = 60; // 提前 60 秒过期

/**
 * 获取缓存的 Access Token
 */
export async function getCachedToken(appId: string): Promise<string | null> {
  const key = `${TOKEN_PREFIX}${appId}`;
  const data = await redis.get(key);
  
  if (!data) return null;
  
  const cache: TokenCacheData = JSON.parse(data);
  
  // 检查是否过期
  if (Date.now() >= cache.expiresAt - TOKEN_EXPIRE_BUFFER * 1000) {
    return null;
  }
  
  return cache.accessToken;
}

/**
 * 缓存 Access Token
 */
export async function setCachedToken(
  appId: string, 
  accessToken: string, 
  expiresIn: number
): Promise<void> {
  const key = `${TOKEN_PREFIX}${appId}`;
  const cache: TokenCacheData = {
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  
  // 设置过期时间与 token 一致
  await redis.setex(key, expiresIn - TOKEN_EXPIRE_BUFFER, JSON.stringify(cache));
}

/**
 * 清除缓存的 Access Token
 */
export async function clearCachedToken(appId: string): Promise<void> {
  const key = `${TOKEN_PREFIX}${appId}`;
  await redis.del(key);
}
```

#### 4.1.3 微信客户端 (client.ts)

```typescript
import axios from 'axios';
import type { WechatConfig, DraftArticle, DraftResponse, ImageUploadResponse } from './types.js';
import { getCachedToken, setCachedToken, clearCachedToken } from './token-cache.js';

const WECHAT_API_BASE = process.env.WECHAT_PROXY_URL 
  ? `${process.env.WECHAT_PROXY_URL}/wechat`
  : 'https://api.weixin.qq.com';

/**
 * 微信公众号客户端
 */
export class WechatClient {
  private config: WechatConfig;

  constructor(config: WechatConfig) {
    this.config = config;
  }

  /**
   * 获取 Access Token
   * 优先从缓存获取，缓存不存在或过期则重新请求
   */
  async getAccessToken(): Promise<string> {
    // 1. 尝试从缓存获取
    const cachedToken = await getCachedToken(this.config.appId);
    if (cachedToken) {
      return cachedToken;
    }

    // 2. 重新请求
    const url = `${WECHAT_API_BASE}/cgi-bin/token?grant_type=client_credential&appid=${this.config.appId}&secret=${this.config.appSecret}`;
    
    const response = await axios.get(url);
    const data = response.data;

    if (data.errcode) {
      throw new Error(`获取 Access Token 失败: ${data.errmsg} (${data.errcode})`);
    }

    // 3. 缓存 Token
    await setCachedToken(this.config.appId, data.access_token, data.expires_in);

    return data.access_token;
  }

  /**
   * 创建草稿
   */
  async addDraft(articles: DraftArticle[]): Promise<DraftResponse> {
    try {
      const accessToken = await this.getAccessToken();
      const url = `${WECHAT_API_BASE}/cgi-bin/draft/add?access_token=${accessToken}`;

      const response = await axios.post(url, {
        articles: articles.map(article => ({
          article_type: 'news',
          title: article.title,
          author: article.author || '',
          digest: article.digest || '',
          content: article.content,
          thumb_media_id: article.thumb_media_id,
          need_open_comment: article.need_open_comment ?? 0,
          only_fans_can_comment: article.only_fans_can_comment ?? 0,
        })),
      }, {
        headers: { 'Content-Type': 'application/json;charset=utf-8' },
      });

      const data = response.data;

      if (data.errcode) {
        // Token 失效时清除缓存
        if (data.errcode === 40001 || data.errcode === 42001) {
          await clearCachedToken(this.config.appId);
        }
        return { success: false, error: `${data.errmsg} (${data.errcode})` };
      }

      return { success: true, media_id: data.media_id };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : '未知错误' 
      };
    }
  }

  /**
   * 上传图片素材
   */
  async uploadImage(imageBuffer: Buffer, filename: string): Promise<ImageUploadResponse> {
    try {
      const accessToken = await this.getAccessToken();
      const url = `${WECHAT_API_BASE}/cgi-bin/material/add_material?access_token=${accessToken}&type=image`;

      const FormData = (await import('form-data')).default;
      const form = new FormData();
      form.append('media', imageBuffer, { filename });

      const response = await axios.post(url, form, {
        headers: form.getHeaders(),
      });

      const data = response.data;

      if (data.errcode) {
        return { success: false, error: `${data.errmsg} (${data.errcode})` };
      }

      return { success: true, media_id: data.media_id, url: data.url };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : '未知错误' 
      };
    }
  }

  /**
   * 获取草稿列表
   */
  async getDraftList(offset: number = 0, count: number = 10): Promise<any> {
    const accessToken = await this.getAccessToken();
    const url = `${WECHAT_API_BASE}/cgi-bin/draft/batchget?access_token=${accessToken}`;

    const response = await axios.post(url, { offset, count });
    return response.data;
  }
}
```

### 4.2 内容格式化模块

目录：`backend/src/utils/wechat-formatter.ts`

```typescript
import { marked } from 'marked';

/**
 * 样式模板配置
 */
export const STYLE_TEMPLATES: Record<string, string> = {
  basic: 'basic',
  classic: 'classic',
  minimal: 'minimal',
  koala: 'koala',
  // 可扩展更多样式
};

/**
 * 样式模板 CSS 内容
 * 从 wechatPublic/src/styles 目录加载
 */
export const STYLE_CSS: Record<string, string> = {
  // 样式内容将在实现时从 CSS 文件导入
};

/**
 * 格式化选项
 */
export interface FormatOptions {
  style?: string;          // 样式模板名称
  customCss?: string;      // 自定义 CSS
}

/**
 * 将 Markdown 转换为微信公众号支持的 HTML
 */
export function markdownToWechatHtml(
  markdown: string, 
  options: FormatOptions = {}
): string {
  const styleName = options.style || 'koala';
  const styleClass = STYLE_TEMPLATES[styleName] || 'koala';
  
  // 使用 marked 解析 Markdown
  const htmlContent = marked(markdown);
  
  // 获取样式 CSS
  const styleCss = options.customCss || STYLE_CSS[styleName] || '';
  
  // 构建完整 HTML
  const fullHtml = `
<section class="${styleClass}">
  <style>
    ${styleCss}
  </style>
  ${htmlContent}
</section>
  `.trim();
  
  return fullHtml;
}

/**
 * 将纯文本转换为微信 HTML（自动识别段落）
 */
export function textToWechatHtml(
  text: string,
  options: FormatOptions = {}
): string {
  // 将纯文本转换为 Markdown 格式
  const paragraphs = text
    .split(/\n\n+/)
    .map(p => p.trim())
    .filter(p => p)
    .join('\n\n');
  
  return markdownToWechatHtml(paragraphs, options);
}

/**
 * 智能格式化（自动检测 Markdown 或纯文本）
 */
export function formatToWechatHtml(
  content: string,
  options: FormatOptions = {}
): string {
  // 简单检测是否为 Markdown
  const isMarkdown = /^#|\*\*|^\- |^\d+\.|`{1,3}|\[.*\]\(.*\)/m.test(content);
  
  if (isMarkdown) {
    return markdownToWechatHtml(content, options);
  }
  
  return textToWechatHtml(content, options);
}
```

### 4.3 Worker 任务处理器

文件：`backend/src/worker/wechat.handler.ts`

```typescript
import { Job } from 'bullmq';
import { Prisma } from '@prisma/client';
import { BaseTaskHandler } from './base.handler.js';
import { TaskResult } from '../queue/types.js';
import { TASK_PROCESSING_CONFIG } from '../queue/config.js';
import { updateTaskStatus } from '../queue/task.queue.js';
import { WechatClient } from '../connectors/wechat/client.js';
import { formatToWechatHtml } from '../utils/wechat-formatter.js';
import type { WechatDraftTaskData } from '../queue/types.js';

/**
 * 微信草稿发布任务处理器
 */
export class WechatDraftTaskHandler extends BaseTaskHandler<WechatDraftTaskData> {
  taskType = 'wechat_draft';

  async handle(job: Job<WechatDraftTaskData>): Promise<TaskResult> {
    const startTime = Date.now();
    const data = job.data;

    console.log(`[WechatDraftTaskHandler] Processing task ${job.id} for agent ${data.agentId}`);

    try {
      await updateTaskStatus(job.id!, 'active', { startedAt: new Date() });

      const result = await this.withTimeout(
        this.publishDraft(data),
        TASK_PROCESSING_CONFIG.taskTimeout
      );

      const duration = Date.now() - startTime;
      
      await updateTaskStatus(job.id!, 'completed', {
        result: result.output as Prisma.InputJsonValue,
        completedAt: new Date(),
        duration,
      });

      console.log(`[WechatDraftTaskHandler] Task ${job.id} completed in ${duration}ms`);
      return this.createSuccessResult(result.output, duration);
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      console.error(`[WechatDraftTaskHandler] Task ${job.id} failed:`, errorMessage);

      await updateTaskStatus(job.id!, 'failed', {
        error: errorMessage,
        completedAt: new Date(),
        duration,
      });

      return this.createErrorResult(errorMessage, duration);
    }
  }

  /**
   * 发布草稿
   */
  private async publishDraft(data: WechatDraftTaskData): Promise<TaskResult> {
    const { title, content, author, digest, style, thumbMediaId, wechatConfig } = data;

    // 1. 创建微信客户端
    const client = new WechatClient({
      appId: wechatConfig.appId,
      appSecret: wechatConfig.appSecret,
    });

    // 2. 格式化内容
    const htmlContent = formatToWechatHtml(content, { style });

    // 3. 获取封面 media_id
    const finalThumbMediaId = thumbMediaId || wechatConfig.defaultThumbMediaId;
    
    if (!finalThumbMediaId) {
      return { success: false, error: '未配置封面图片' };
    }

    // 4. 创建草稿
    const result = await client.addDraft([{
      title,
      content: htmlContent,
      author,
      digest,
      thumb_media_id: finalThumbMediaId,
    }]);

    if (result.success) {
      return {
        success: true,
        output: {
          media_id: result.media_id,
          title,
          contentLength: content.length,
        },
      };
    }

    return { success: false, error: result.error };
  }
}
```

### 4.4 内置工具

文件：`backend/src/executors/builtin/wechat/index.ts`

```typescript
import type { BuiltinToolFunction } from '../../../models/tool.types.js';
import { getCurrentAgentId, getCurrentAgentConfig } from '../../../connectors/feishu/context.js';
import { addWechatDraftTask } from '../../../queue/task.queue.js';
import { WechatClient } from '../../../connectors/wechat/client.js';
import { formatToWechatHtml } from '../../../utils/wechat-formatter.js';

/**
 * 微信发布草稿工具
 * 支持同步和异步两种模式
 */
export const wechatPublishDraft: BuiltinToolFunction = async (input) => {
  const params = input as {
    title: string;
    content: string;
    author?: string;
    digest?: string;
    style?: string;
    thumbMediaId?: string;
    async?: boolean;
  };

  const agentId = getCurrentAgentId();
  const agentConfig = getCurrentAgentConfig();

  console.log('[WechatTool] publish-draft called:', { params, agentId });

  // 验证 Agent 上下文
  if (!agentId) {
    return { success: false, error: '无法获取 Agent 上下文' };
  }

  // 验证微信配置
  if (!agentConfig?.wechatAppId || !agentConfig?.wechatAppSecret) {
    return { success: false, error: '微信公众号未配置，请先在 Agent 设置中配置微信应用凭证' };
  }

  // 验证必填参数
  if (!params.title || !params.content) {
    return { success: false, error: '标题和内容为必填项' };
  }

  // 获取封面 media_id
  const thumbMediaId = params.thumbMediaId || agentConfig.wechatThumbMediaId;
  if (!thumbMediaId) {
    return { success: false, error: '未配置封面图片，请先上传封面图或配置默认封面' };
  }

  const wechatConfig = {
    appId: agentConfig.wechatAppId as string,
    appSecret: agentConfig.wechatAppSecret as string,
    defaultThumbMediaId: agentConfig.wechatThumbMediaId as string | undefined,
    defaultStyle: (agentConfig as any).wechatDefaultStyle as string | undefined,
  };

  if (params.async) {
    // 异步模式：添加到任务队列
    const { jobId } = await addWechatDraftTask({
      agentId,
      title: params.title,
      content: params.content,
      author: params.author,
      digest: params.digest,
      style: params.style,
      thumbMediaId: params.thumbMediaId,
      wechatConfig,
    });

    return {
      success: true,
      taskId: jobId,
      message: '任务已提交，正在后台处理',
    };
  } else {
    // 同步模式：直接执行
    const client = new WechatClient(wechatConfig);
    
    const htmlContent = formatToWechatHtml(params.content, { 
      style: params.style || wechatConfig.defaultStyle 
    });

    const result = await client.addDraft([{
      title: params.title,
      content: htmlContent,
      author: params.author,
      digest: params.digest,
      thumb_media_id: thumbMediaId,
    }]);

    if (result.success) {
      return {
        success: true,
        mediaId: result.media_id,
        message: '草稿创建成功',
      };
    }

    return {
      success: false,
      error: result.error,
    };
  }
};
```

---

## 五、任务队列集成

### 5.1 类型定义更新

在 `backend/src/queue/types.ts` 中添加：

```typescript
// 在 TaskType 中添加
export type TaskType = 'chat' | 'skill' | 'tool' | 'feishu_message' | 'notify_bot' | 'wechat_draft';

// 添加 WechatDraftTaskData 接口（见 3.2 节）
```

### 5.2 任务队列函数

在 `backend/src/queue/task.queue.ts` 中添加：

```typescript
/**
 * 添加微信草稿任务
 */
export async function addWechatDraftTask(
  data: Omit<WechatDraftTaskData, 'taskType'>,
  options: TaskJobOptions = {}
): Promise<{ jobId: string; dbTaskId: string }> {
  return addTask({ ...data, taskType: 'wechat_draft' }, options);
}
```

### 5.3 Worker 注册

在 `backend/src/worker/index.ts` 中添加：

```typescript
import { wechatDraftTaskHandler } from './wechat.handler.js';

// 注册处理器
handlers.set(wechatDraftTaskHandler.taskType, wechatDraftTaskHandler);
```

---

## 六、前端配置界面

### 6.1 Agent 配置页面更新

在 Agent 设置页面添加微信公众号配置区域：

```tsx
// 微信公众号配置组件
<Accordion defaultExpanded={false}>
  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
    <Typography>微信公众号配置</Typography>
  </AccordionSummary>
  <AccordionDetails>
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <FormControlLabel
        control={
          <Switch
            checked={agent.wechatEnabled}
            onChange={(e) => handleChange('wechatEnabled', e.target.checked)}
          />
        }
        label="启用微信发布"
      />
      
      <TextField
        label="AppID"
        value={agent.wechatAppId || ''}
        onChange={(e) => handleChange('wechatAppId', e.target.value)}
        disabled={!agent.wechatEnabled}
        helperText="微信公众号开发者ID"
      />
      
      <TextField
        label="AppSecret"
        type="password"
        value={agent.wechatAppSecret || ''}
        onChange={(e) => handleChange('wechatAppSecret', e.target.value)}
        disabled={!agent.wechatEnabled}
        helperText="微信公众号开发者密码"
      />
      
      <TextField
        label="默认封面 Media ID"
        value={agent.wechatThumbMediaId || ''}
        onChange={(e) => handleChange('wechatThumbMediaId', e.target.value)}
        disabled={!agent.wechatEnabled}
        helperText="在微信后台上传图片后获取"
      />
      
      <FormControl fullWidth disabled={!agent.wechatEnabled}>
        <InputLabel>默认样式模板</InputLabel>
        <Select
          value={agent.wechatDefaultStyle || 'koala'}
          onChange={(e) => handleChange('wechatDefaultStyle', e.target.value)}
        >
          <MenuItem value="koala">Koala (绿色主题)</MenuItem>
          <MenuItem value="classic">Classic (经典红色)</MenuItem>
          <MenuItem value="minimal">Minimal (简约橙色)</MenuItem>
          <MenuItem value="basic">Basic (基础样式)</MenuItem>
        </Select>
      </FormControl>
    </Box>
  </AccordionDetails>
</Accordion>
```

---

## 七、样式模板集成

### 7.1 样式模板列表

| 模板名称 | 文件名 | 主题色 | 特点 |
|---------|--------|--------|------|
| Koala | koala.css | 绿色 | 清新自然，适合技术文章 |
| Classic | classic.css | 红色 | 经典风格，首字母装饰 |
| Minimal | minimal.css | 橙色 | 简约现代，带图标装饰 |
| Basic | basic.css | 蓝色 | 基础样式，通用性强 |
| Laihu | laihu.css | - | 待确认 |
| HeyRain | heyRain.css | - | 待确认 |

### 7.2 样式集成方式

将 CSS 文件内容转换为 TypeScript 常量：

```typescript
// backend/src/utils/wechat-styles.ts

export const WECHAT_STYLES: Record<string, string> = {
  koala: `
.koala {
  font-family: ptima-Regular;
  padding: 30px;
  /* ... 完整 CSS 内容 */
}
  `,
  classic: `
.classic body {
  font-family: Georgia, serif;
  /* ... 完整 CSS 内容 */
}
  `,
  // ... 其他样式
};
```

---

## 八、API 调用流程

### 8.1 同步调用流程

```
┌──────────────────────────────────────────────────────────────────┐
│                      同步发布草稿流程                             │
├──────────────────────────────────────────────────────────────────┤
│  1. Agent 调用 wechat-publish-draft 工具                         │
│           ↓                                                      │
│  2. 验证 Agent 微信配置                                          │
│           ↓                                                      │
│  3. 获取/刷新 access_token (Redis 缓存)                          │
│           ↓                                                      │
│  4. 格式化内容 (Markdown → HTML + 样式)                          │
│           ↓                                                      │
│  5. 调用微信草稿 API                                             │
│     POST /cgi-bin/draft/add                                     │
│           ↓                                                      │
│  6. 返回 media_id 给 Agent                                      │
└──────────────────────────────────────────────────────────────────┘
```

### 8.2 异步调用流程

```
┌──────────────────────────────────────────────────────────────────┐
│                      异步发布草稿流程                             │
├──────────────────────────────────────────────────────────────────┤
│  1. Agent 调用 wechat-publish-draft 工具 (async: true)          │
│           ↓                                                      │
│  2. 创建任务记录 (数据库)                                        │
│           ↓                                                      │
│  3. 添加任务到 BullMQ 队列                                       │
│           ↓                                                      │
│  4. 返回 taskId 给 Agent                                        │
│           ↓                                                      │
│  5. Worker 拉取任务并执行                                        │
│           ↓                                                      │
│  6. 更新任务状态和结果                                           │
└──────────────────────────────────────────────────────────────────┘
```

---

## 九、文件改动清单

| 文件路径 | 操作 | 说明 |
|----------|------|------|
| `backend/prisma/schema.prisma` | 修改 | 添加微信配置字段 |
| `backend/src/connectors/wechat/client.ts` | 新建 | 微信 API 客户端 |
| `backend/src/connectors/wechat/types.ts` | 新建 | 类型定义 |
| `backend/src/connectors/wechat/token-cache.ts` | 新建 | Token 缓存 |
| `backend/src/connectors/wechat/index.ts` | 新建 | 导出入口 |
| `backend/src/queue/types.ts` | 修改 | 添加 WechatDraftTaskData |
| `backend/src/queue/task.queue.ts` | 修改 | 添加 addWechatDraftTask |
| `backend/src/worker/wechat.handler.ts` | 新建 | 微信草稿任务处理器 |
| `backend/src/worker/index.ts` | 修改 | 注册 wechat.handler |
| `backend/src/executors/builtin/wechat/index.ts` | 新建 | 微信工具实现 |
| `backend/src/executors/builtin/index.ts` | 修改 | 注册微信工具 |
| `backend/src/utils/wechat-formatter.ts` | 新建 | 内容格式化 |
| `backend/src/utils/wechat-styles.ts` | 新建 | 样式模板常量 |
| `frontend/src/pages/AgentPage.tsx` | 修改 | 添加微信配置 UI |
| `frontend/src/components/wechat/StylePreview.tsx` | 新建 | 样式预览组件 |

---

## 十、环境变量配置

```bash
# 微信代理服务器（可选，用于 IP 白名单问题）
WECHAT_PROXY_URL=https://wechat-proxy.example.com

# Redis 配置（已有，用于 Token 缓存）
REDIS_HOST=localhost
REDIS_PORT=6379
```

---

## 十一、测试计划

### 11.1 单元测试

- [ ] WechatClient.getAccessToken() - Token 获取和缓存
- [ ] WechatClient.addDraft() - 草稿创建
- [ ] formatToWechatHtml() - 内容格式化
- [ ] Token 缓存过期处理

### 11.2 集成测试

- [ ] 同步发布草稿完整流程
- [ ] 异步发布草稿完整流程
- [ ] Worker 任务处理
- [ ] 错误处理和重试

### 11.3 端到端测试

- [ ] Agent 配置微信凭证
- [ ] Agent 调用工具发布草稿
- [ ] 微信后台验证草稿内容

---

## 十二、部署注意事项

1. **IP 白名单**：确保云服务器 IP 已添加到微信公众号后台
2. **HTTPS**：微信 API 要求 HTTPS，代理服务器需配置 SSL 证书
3. **Redis**：确保 Redis 服务可用，用于 Token 缓存
4. **日志**：开启详细日志便于排查问题

---

## 十三、后续扩展

1. **图片上传**：支持动态上传封面图片
2. **多图文**：支持一次发布多篇图文
3. **定时发布**：支持定时发布功能
4. **素材管理**：管理已上传的图片素材
5. **样式编辑器**：可视化编辑文章样式
