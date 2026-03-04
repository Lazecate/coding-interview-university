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
  '.pdf': 'document_parser',
  '.docx': 'document_parser',
  '.doc': 'document_parser',
  '.xlsx': 'document_parser',
  '.xls': 'document_parser',
  '.csv': 'document_parser',
  '.json': 'document_parser',
  '.txt': 'document_parser',
  '.md': 'document_parser',
};

export const fileInfo: BuiltinToolFunction = async (input) => {
  const { filename, filePath } = input as {
    filename?: string;
    filePath?: string;
  };

  const startTime = Date.now();
  console.log(`[FileInfo] 开始执行:`, { filename, filePath });

  try {
    if (!filename && !filePath) {
      console.error('[FileInfo] 缺少必要参数');
      return {
        success: false,
        error: '缺少必要参数: filename 或 filePath 至少需要一个',
      };
    }

    let actualFilePath = filePath;
    let actualFilename = filename;

    if (filePath && filename) {
      try {
        const stats = await fs.stat(filePath);
        if (stats.isDirectory()) {
          actualFilePath = path.join(filePath, filename);
          console.log(`[FileInfo] filePath 是目录，拼接完整路径: ${actualFilePath}`);
          
          const combinedStats = await fs.stat(actualFilePath);
          if (combinedStats.isDirectory()) {
            return {
              success: false,
              error: `拼接后的路径 ${actualFilePath} 仍然是目录`,
              hint: '请提供具体的文件路径',
              filePath: actualFilePath,
              isDirectory: true,
            };
          }
        }
      } catch (error) {
        console.log(`[FileInfo] 无法检查路径，使用原始 filePath: ${filePath}`);
      }
    }

    const ext = path.extname(actualFilename || actualFilePath || '').toLowerCase();
    const baseName = path.basename(actualFilename || actualFilePath || '');
    
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
    const category = FILE_CATEGORIES[ext] || 'unknown';
    const suggestedParser = PARSER_SUGGESTIONS[ext] || null;

    console.log(`[FileInfo] 文件信息: ${baseName}`);
    console.log(`[FileInfo] 扩展名: ${ext}, MIME: ${mimeType}, 分类: ${category}`);
    
    if (suggestedParser) {
      console.log(`[FileInfo] 建议使用解析器: ${suggestedParser}`);
    }

    const result: Record<string, any> = {
      success: true,
      filename: actualFilename || baseName,
      filePath: actualFilePath || null,
      extension: ext || null,
      mimeType,
      category,
      suggestedParser,
      isSupported: !!MIME_TYPES[ext],
    };

    if (actualFilePath) {
      try {
        const stats = await fs.stat(actualFilePath);
        result.fileSize = stats.size;
        result.fileSizeFormatted = formatFileSize(stats.size);
        result.createdAt = stats.birthtime;
        result.modifiedAt = stats.mtime;
        result.isDirectory = stats.isDirectory();
        result.isFile = stats.isFile();
        console.log(`[FileInfo] 文件大小: ${result.fileSizeFormatted}`);
        console.log(`[FileInfo] 是文件: ${result.isFile}, 是目录: ${result.isDirectory}`);
      } catch (statError) {
        console.error(`[FileInfo] 文件访问失败: ${statError instanceof Error ? statError.message : '未知错误'}`);
        result.fileAccessError = `无法访问文件: ${statError instanceof Error ? statError.message : '未知错误'}`;
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[FileInfo] 执行完成, 耗时: ${duration}ms`);

    return {
      ...result,
      _meta: {
        duration,
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[FileInfo] 执行失败, 耗时: ${duration}ms:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '文件信息读取失败',
      _meta: {
        duration,
      }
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
