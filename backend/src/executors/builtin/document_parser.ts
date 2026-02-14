import type { BuiltinToolFunction } from '../../models/tool.types.js';
import fs from 'fs/promises';
import path from 'path';

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.yaml': 'application/x-yaml',
  '.yml': 'application/x-yaml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.zip': 'application/zip',
  '.tar': 'application/x-tar',
  '.gz': 'application/gzip',
};

const FILE_CATEGORIES: Record<string, string> = {
  '.pdf': 'document',
  '.docx': 'document',
  '.doc': 'document',
  '.xlsx': 'spreadsheet',
  '.xls': 'spreadsheet',
  '.pptx': 'presentation',
  '.ppt': 'presentation',
  '.txt': 'text',
  '.md': 'text',
  '.html': 'text',
  '.htm': 'text',
  '.csv': 'data',
  '.json': 'data',
  '.xml': 'data',
  '.yaml': 'data',
  '.yml': 'data',
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.gif': 'image',
  '.webp': 'image',
  '.svg': 'image',
  '.mp3': 'audio',
  '.mp4': 'video',
  '.zip': 'archive',
  '.tar': 'archive',
  '.gz': 'archive',
};

const PARSER_SUGGESTIONS: Record<string, string> = {
  '.pdf': 'pdf_parser',
  '.docx': 'docx_parser',
  '.doc': 'doc_parser',
  '.xlsx': 'xlsx_parser',
  '.xls': 'xls_parser',
  '.pptx': 'pptx_parser',
  '.ppt': 'ppt_parser',
  '.csv': 'csv_parser',
  '.json': 'json_parser',
  '.png': 'image_parser',
  '.jpg': 'image_parser',
  '.jpeg': 'image_parser',
  '.gif': 'image_parser',
  '.webp': 'image_parser',
};

export const documentParser: BuiltinToolFunction = async (input) => {
  const { filename, filePath } = input as {
    filename: string;
    filePath: string;
  };

  try {
    if (!filename && !filePath) {
      return {
        success: false,
        error: '缺少必要参数: filename 或 filePath 至少需要一个',
      };
    }

    const ext = path.extname(filename || filePath).toLowerCase();
    const baseName = path.basename(filename || filePath);
    
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
    const category = FILE_CATEGORIES[ext] || 'unknown';
    const suggestedParser = PARSER_SUGGESTIONS[ext] || null;

    const result: Record<string, any> = {
      success: true,
      filename: filename || baseName,
      filePath: filePath || null,
      extension: ext || null,
      mimeType,
      category,
      suggestedParser,
      isSupported: !!MIME_TYPES[ext],
    };

    if (filePath) {
      try {
        const stats = await fs.stat(filePath);
        result.fileSize = stats.size;
        result.fileSizeFormatted = formatFileSize(stats.size);
        result.createdAt = stats.birthtime;
        result.modifiedAt = stats.mtime;
        result.isDirectory = stats.isDirectory();
        result.isFile = stats.isFile();
      } catch (statError) {
        result.fileAccessError = `无法访问文件: ${statError instanceof Error ? statError.message : '未知错误'}`;
      }
    }

    if (category === 'text' && filePath) {
      try {
        const buffer = await fs.readFile(filePath);
        const content = buffer.toString('utf-8');
        result.preview = content.slice(0, 500);
        result.lineCount = content.split('\n').length;
        result.charCount = content.length;
        result.encoding = 'utf-8';
      } catch (readError) {
        result.readError = `无法读取文件内容: ${readError instanceof Error ? readError.message : '未知错误'}`;
      }
    }

    if (category === 'data' && filePath && ext === '.json') {
      try {
        const buffer = await fs.readFile(filePath);
        const content = buffer.toString('utf-8');
        const parsed = JSON.parse(content);
        result.dataType = Array.isArray(parsed) ? 'array' : typeof parsed;
        if (Array.isArray(parsed)) {
          result.itemCount = parsed.length;
        } else if (typeof parsed === 'object' && parsed !== null) {
          result.keyCount = Object.keys(parsed).length;
        }
      } catch (parseError) {
        result.parseError = `JSON 解析失败: ${parseError instanceof Error ? parseError.message : '未知错误'}`;
      }
    }

    return result;
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : '文件信息读取失败',
    };
  }
};

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
