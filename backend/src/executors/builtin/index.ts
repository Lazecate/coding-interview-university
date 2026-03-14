import { toolRegistry } from '../tool.registry.js';
import type { ToolDefinition } from '../../models/tool.types.js';
import { calculator } from './calculator.js';
import { textTransform } from './text_transform.js';
import { jsonPath } from './json_path.js';
import { datetime } from './datetime.js';
import { documentParser } from './document_parser.js';
import { fileInfo } from './file_info.js';
import { httpRequest } from './http_request.js';
import { webScraper } from './web_scraper.js';
import { feishuSendMessage, feishuSendCard, feishuCreateDocument, feishuReadDocument } from './feishu/index.js';
import { textToImage } from './text_to_image.js';
import { executeSearchKnowledgeBase } from './search_knowledge_base.js';
import { delegateToAgent, delegateParallel } from './delegate.js';

/**
 * 内置工具定义
 */
const builtinTools: Array<{ definition: ToolDefinition; func: any }> = [
  {
    definition: {
      id: 'calculator',
      name: 'Calculator',
      version: '1.0.0',
      description: 'Perform mathematical calculations',
      category: 'compute',
      tags: ['math', 'calculation'],
      inputSchema: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'Mathematical expression to evaluate',
          },
        },
        required: ['expression'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          expression: { type: 'string' },
          result: { type: 'number' },
          type: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'calculator',
        timeout: 5,
      },
      permissions: {
        network: false,
        filesystem: [],
        envVars: [],
      },
    },
    func: calculator,
  },
  {
    definition: {
      id: 'text_transform',
      name: 'Text Transform',
      version: '1.0.0',
      description: 'Transform text with various operations',
      category: 'compute',
      tags: ['text', 'transform', 'encoding'],
      inputSchema: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
            description: 'Text to transform',
          },
          operation: {
            type: 'string',
            enum: ['uppercase', 'lowercase', 'capitalize', 'reverse', 'trim', 'base64_encode', 'base64_decode', 'url_encode', 'url_decode', 'clean'],
            description: 'Transformation operation',
          },
        },
        required: ['text', 'operation'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          original: { type: 'string' },
          operation: { type: 'string' },
          result: { type: 'string' },
          length: { type: 'number' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'text_transform',
        timeout: 5,
      },
      permissions: {
        network: false,
        filesystem: [],
        envVars: [],
      },
    },
    func: textTransform,
  },
  {
    definition: {
      id: 'json_path',
      name: 'JSON Path',
      version: '1.1.0',
      description: 'Extract values from JSON data using path expressions. Supports nested JSON string parsing.',
      category: 'data',
      tags: ['json', 'extract', 'path'],
      inputSchema: {
        type: 'object',
        properties: {
          data: {
            type: 'object',
            description: 'JSON data to extract from (can be object or JSON string)',
          },
          path: {
            type: 'string',
            description: 'Path expression (e.g., $.user.name, $.body.answer, $.items[0].name)',
          },
          parseNested: {
            type: 'boolean',
            default: true,
            description: 'Whether to automatically parse nested JSON strings',
          },
        },
        required: ['data', 'path'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          path: { type: 'string' },
          value: {},
          type: { type: 'string' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'json_path',
        timeout: 5,
      },
      permissions: {
        network: false,
        filesystem: [],
        envVars: [],
      },
    },
    func: jsonPath,
  },
  {
    definition: {
      id: 'datetime',
      name: 'DateTime',
      version: '1.0.0',
      description: 'Date and time operations',
      category: 'system',
      tags: ['date', 'time', 'datetime'],
      inputSchema: {
        type: 'object',
        properties: {
          operation: {
            type: 'string',
            enum: ['now', 'parse', 'timestamp', 'add', 'subtract'],
            description: 'Operation to perform',
          },
          value: {
            type: 'string',
            description: 'Value for the operation',
          },
        },
        required: ['operation'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          operation: { type: 'string' },
          iso: { type: 'string' },
          timestamp: { type: 'number' },
          year: { type: 'number' },
          month: { type: 'number' },
          day: { type: 'number' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'datetime',
        timeout: 5,
      },
      permissions: {
        network: false,
        filesystem: [],
        envVars: [],
      },
    },
    func: datetime,
  },
  {
    definition: {
      id: 'file_info',
      name: 'File Info',
      version: '1.0.0',
      description: 'Read file metadata and determine file type. Helps downstream tools match appropriate parsers based on file extension and MIME type.',
      category: 'file',
      tags: ['file', 'metadata', 'type', 'info'],
      inputSchema: {
        type: 'object',
        properties: {
          filename: {
            type: 'string',
            description: 'File name with extension (e.g., document.pdf)',
          },
          filePath: {
            type: 'string',
            description: 'Full path to the file on server',
          },
        },
        required: [],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          filename: { type: 'string' },
          filePath: { type: 'string' },
          extension: { type: 'string' },
          mimeType: { type: 'string' },
          category: { type: 'string' },
          suggestedParser: { type: 'string' },
          isSupported: { type: 'boolean' },
          fileSize: { type: 'number' },
          fileSizeFormatted: { type: 'string' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'file_info',
        timeout: 10,
      },
      permissions: {
        network: false,
        filesystem: ['read'],
        envVars: [],
      },
    },
    func: fileInfo,
  },
  {
    definition: {
      id: 'document_parser',
      name: 'Document Parser',
      version: '1.0.0',
      description: '解析多种文档格式（PDF、DOCX、TXT、CSV、JSON），提取文本内容',
      category: 'file',
      tags: ['document', 'parser', 'pdf', 'docx', 'txt', 'csv', 'json'],
      inputSchema: {
        type: 'object',
        properties: {
          filename: {
            type: 'string',
            description: '文件名（用于判断文件类型）',
          },
          filePath: {
            type: 'string',
            description: '文件路径',
          },
          content: {
            type: 'string',
            description: '文件内容（Base64 编码）',
          },
          parseContent: {
            type: 'boolean',
            default: false,
            description: '是否解析文件内容',
          },
        },
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          filename: { type: 'string' },
          extension: { type: 'string' },
          mimeType: { type: 'string' },
          category: { type: 'string' },
          parsed: { type: 'object' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'document_parser',
        timeout: 60,
      },
      permissions: {
        network: false,
        filesystem: ['read'],
        envVars: [],
      },
    },
    func: documentParser,
  },
  {
    definition: {
      id: 'http_request',
      name: 'HTTP Request',
      version: '1.0.0',
      description: '发送 HTTP 请求，支持 GET、POST、PUT、DELETE 等方法',
      category: 'network',
      tags: ['http', 'request', 'api', 'rest'],
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: '请求 URL',
          },
          method: {
            type: 'string',
            enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
            default: 'GET',
            description: 'HTTP 方法',
          },
          headers: {
            type: 'object',
            description: '请求头',
          },
          body: {
            type: 'object',
            description: '请求体（POST/PUT/PATCH）',
          },
          timeout: {
            type: 'number',
            default: 30000,
            description: '超时时间（毫秒）',
          },
        },
        required: ['url'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          status: { type: 'number' },
          statusText: { type: 'string' },
          data: { type: 'object' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'http_request',
        timeout: 60,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: httpRequest,
  },
  {
    definition: {
      id: 'web_scraper',
      name: 'Web Scraper',
      version: '1.0.0',
      description: '抓取网页内容，提取标题、描述、正文和链接',
      category: 'network',
      tags: ['web', 'scraper', 'html', 'crawl'],
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: '要抓取的网页 URL',
          },
          selector: {
            type: 'string',
            description: 'CSS 选择器（可选）',
          },
          timeout: {
            type: 'number',
            default: 30000,
            description: '超时时间（毫秒）',
          },
        },
        required: ['url'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          url: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          textContent: { type: 'string' },
          links: { type: 'array', items: { type: 'string' } },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'web_scraper',
        timeout: 60,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: webScraper,
  },
  {
    definition: {
      id: 'feishu-send-message',
      name: 'Feishu Send Message',
      version: '1.0.0',
      description: 'Send a text message to a Feishu user or chat',
      category: 'integration',
      tags: ['feishu', 'message', 'notification'],
      inputSchema: {
        type: 'object',
        properties: {
          receiver: {
            type: 'string',
            description: 'Receiver Open ID or Chat ID',
          },
          receiverType: {
            type: 'string',
            enum: ['user', 'chat'],
            description: 'Receiver type: user or chat',
            default: 'user',
          },
          content: {
            type: 'string',
            description: 'Message content to send',
          },
        },
        required: ['receiver', 'content'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          messageId: { type: 'string' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'feishu-send-message',
        timeout: 30,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: feishuSendMessage,
  },
  {
    definition: {
      id: 'feishu-send-card',
      name: 'Feishu Send Card',
      version: '1.0.0',
      description: 'Send an interactive card message to Feishu',
      category: 'integration',
      tags: ['feishu', 'card', 'interactive'],
      inputSchema: {
        type: 'object',
        properties: {
          receiver: {
            type: 'string',
            description: 'Receiver Open ID or Chat ID',
          },
          receiverType: {
            type: 'string',
            enum: ['user', 'chat'],
            description: 'Receiver type',
            default: 'user',
          },
          cardContent: {
            type: 'object',
            description: 'Card message content in Feishu card format',
          },
        },
        required: ['receiver', 'cardContent'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          messageId: { type: 'string' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'feishu-send-card',
        timeout: 30,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: feishuSendCard,
  },
  {
    definition: {
      id: 'feishu-create-document',
      name: 'Feishu Create Document',
      version: '1.0.0',
      description: 'Create a new Feishu cloud document',
      category: 'integration',
      tags: ['feishu', 'document', 'docx'],
      inputSchema: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Document title',
          },
          content: {
            type: 'string',
            description: 'Document content (Markdown supported)',
          },
        },
        required: ['title', 'content'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          documentUrl: { type: 'string' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'feishu-create-document',
        timeout: 30,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: feishuCreateDocument,
  },
  {
    definition: {
      id: 'feishu-read-document',
      name: '飞书读取文档',
      version: '1.0.0',
      description: '读取飞书云文档的内容。可以传入文档URL或文档token',
      category: 'integration',
      tags: ['feishu', 'document', 'docx', 'read'],
      inputSchema: {
        type: 'object',
        properties: {
          documentUrlOrToken: {
            type: 'string',
            description: '飞书文档URL或文档token，如 https://lokatour.feishu.cn/docx/FOoMddhdhob07SxK2ahcctmXnBf',
          },
        },
        required: ['documentUrlOrToken'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          content: { type: 'string' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'feishu-read-document',
        timeout: 30,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: feishuReadDocument,
  },
  {
    definition: {
      id: 'text_to_image',
      name: 'Text to Image',
      version: '1.1.0',
      description: '根据文本描述生成图像，支持万相(Wanx)系列多模型选择：turbo快速、plus高质量、max最高质量',
      category: 'integration',
      tags: ['image', 'ai', 'generation', 'wanx', 'z-image'],
      inputSchema: {
        type: 'object',
        properties: {
          prompt: {
            type: 'string',
            description: '图像生成提示词，描述你想要的图像内容',
          },
          model: {
            type: 'string',
            enum: ['auto', 'wan2.6-t2i', 'qwen-image-max', 'qwen-image-plus-2026-01-09', 'z-image-turbo', 'wan2.6-t2v', 'wan2.6-i2v', 'wan2.6-i2v-flash'],
            default: 'auto',
            description: '选择模型：auto自动选择，wan2.6-t2i万相文生图(通用)，qwen-image-max千问图像Max(最高质量)，qwen-image-plus-2026-01-09千问图像Plus特定版本，z-image-turbo快速生成，wan2.6-t2v文生视频，wan2.6-i2v图生视频，wan2.6-i2v-flash快速图生视频',
          },
          quality: {
            type: 'string',
            enum: ['fast', 'standard', 'high', 'ultra'],
            description: '质量偏好：fast快速(使用z-image-turbo)，standard标准(使用wan2.6-t2i)，high高质量(使用qwen-image-max)，ultra最高质量(使用qwen-image-max)。配合auto模型使用',
          },
          size: {
            type: 'string',
            enum: ['1024*1024', '1280*720', '720*1280', '1920*1080', '1080*1920'],
            default: '1024*1024',
            description: '生成图像的尺寸',
          },
          negative_prompt: {
            type: 'string',
            description: '负面提示词，描述你不希望在图像中出现的内容（可选）',
          },
          seed: {
            type: 'number',
            description: '随机种子，用于复现结果（可选）',
          },
          n: {
            type: 'number',
            default: 1,
            description: '生成图像数量（目前仅支持1张）',
          },
        },
        required: ['prompt'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              images: { type: 'array', items: { type: 'string' } },
              model: { type: 'string' },
              modelId: { type: 'string' },
              quality: { type: 'string' },
              description: { type: 'string' },
              prompt: { type: 'string' },
              size: { type: 'string' },
              taskId: { type: 'string' },
              requestId: { type: 'string' },
            },
          },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'text_to_image',
        timeout: 120,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: ['BAILIAN_API_KEY'],
      },
    },
    func: textToImage,
  },
  {
    definition: {
      id: 'search_knowledge_base',
      name: 'search_knowledge_base',
      version: '1.0.0',
      description: '在知识库中检索相关信息。当用户的问题可能需要参考文档、规范或历史资料时使用。',
      category: 'data',
      tags: ['knowledge', 'search', 'rag', 'retrieval'],
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '检索关键词或问题',
          },
          knowledgeBaseId: {
            type: 'string',
            description: '指定知识库 ID（可选，不指定则搜索所有可用知识库）',
          },
          topK: {
            type: 'number',
            description: '返回结果数量，默认 5',
          },
        },
        required: ['query'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          results: { type: 'array' },
          totalFound: { type: 'number' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'search_knowledge_base',
        timeout: 30,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: executeSearchKnowledgeBase,
  },
  {
    definition: {
      id: 'delegate_to_agent',
      name: 'delegate_to_agent',
      version: '1.0.0',
      description: '将子任务分派给指定的 Agent 执行。适用于当前任务需要其他专业 Agent 协助的场景。主 Agent 负责拆解任务、分派执行、汇总结果。',
      category: 'system',
      tags: ['agent', 'delegate', 'collaboration'],
      inputSchema: {
        type: 'object',
        properties: {
          agentName: {
            type: 'string',
            description: '目标 Agent 的名称',
          },
          task: {
            type: 'string',
            description: '要分派的具体任务描述',
          },
        },
        required: ['agentName', 'task'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          agentName: { type: 'string' },
          response: { type: 'string' },
          usage: { type: 'object' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'delegate_to_agent',
        timeout: 120,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: delegateToAgent,
  },
  {
    definition: {
      id: 'delegate_parallel',
      name: 'delegate_parallel',
      version: '1.0.0',
      description: '并行将多个子任务分派给不同 Agent 执行。所有任务同时开始，等待全部完成后返回结果。',
      category: 'system',
      tags: ['agent', 'delegate', 'parallel', 'collaboration'],
      inputSchema: {
        type: 'object',
        properties: {
          tasks: {
            type: 'array',
            description: '子任务列表',
            items: {
              type: 'object',
              properties: {
                agentName: { type: 'string', description: '目标 Agent 名称' },
                task: { type: 'string', description: '任务描述' },
              },
              required: ['agentName', 'task'],
            },
          },
        },
        required: ['tasks'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          results: { type: 'array' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'delegate_parallel',
        timeout: 300,
      },
      permissions: {
        network: true,
        filesystem: [],
        envVars: [],
      },
    },
    func: delegateParallel,
  },
];

/**
 * 注册所有内置工具
 */
export function registerBuiltinTools(): void {
  for (const { definition, func } of builtinTools) {
    toolRegistry.register(definition);
    toolRegistry.registerBuiltin(definition.id, func);
  }
}
