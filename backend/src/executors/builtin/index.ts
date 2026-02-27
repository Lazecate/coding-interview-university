import { toolRegistry } from '../tool.registry.js';
import type { ToolDefinition } from '../../models/tool.types.js';
import { calculator } from './calculator.js';
import { textTransform } from './text_transform.js';
import { jsonPath } from './json_path.js';
import { datetime } from './datetime.js';
import { documentParser } from './document_parser.js';
import { fileInfo } from './file_info.js';
import { pdfParser } from './pdf_parser.js';
import { httpRequest } from './http_request.js';
import { webScraper } from './web_scraper.js';
import { feishuSendMessage, feishuSendCard, feishuCreateDocument, feishuReadDocument } from './feishu/index.js';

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
      id: 'pdf_parser',
      name: 'PDF Parser',
      version: '1.0.0',
      description: '解析 PDF 文件，提取文本内容',
      category: 'file',
      tags: ['pdf', 'parser', 'document'],
      inputSchema: {
        type: 'object',
        properties: {
          file: {
            type: 'string',
            description: 'PDF 文件的 Base64 编码内容',
          },
          filePath: {
            type: 'string',
            description: 'PDF 文件路径',
          },
          content: {
            type: 'string',
            description: 'PDF 文件内容（Base64）',
          },
        },
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          text: { type: 'string' },
          pages: { type: 'number' },
          info: { type: 'object' },
          error: { type: 'string' },
        },
      },
      execution: {
        type: 'builtin',
        entrypoint: 'pdf_parser',
        timeout: 60,
      },
      permissions: {
        network: false,
        filesystem: ['read'],
        envVars: [],
      },
    },
    func: pdfParser,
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
