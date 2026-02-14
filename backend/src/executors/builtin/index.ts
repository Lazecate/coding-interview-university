import { toolRegistry } from '../tool.registry.js';
import type { ToolDefinition } from '../../models/tool.types.js';
import { calculator } from './calculator.js';
import { textTransform } from './text_transform.js';
import { jsonPath } from './json_path.js';
import { datetime } from './datetime.js';
import { documentParser } from './document_parser.js';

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
            enum: ['uppercase', 'lowercase', 'capitalize', 'reverse', 'trim', 'base64_encode', 'base64_decode', 'url_encode', 'url_decode'],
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
    func: documentParser,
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
