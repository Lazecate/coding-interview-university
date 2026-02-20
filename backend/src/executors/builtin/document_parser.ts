import type { BuiltinToolFunction } from '../../models/tool.types.js';
import fs from 'fs/promises';
import path from 'path';
import chardet from 'chardet';
import csvParser from 'csv-parser';
import { Readable } from 'stream';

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
};

export const documentParser: BuiltinToolFunction = async (input) => {
  const { filename, filePath, content, parseContent = false } = input as {
    filename?: string;
    filePath?: string;
    content?: string;
    parseContent?: boolean;
  };

  const startTime = Date.now();
  console.log('[DocumentParser] 开始执行:', { filename, filePath, hasContent: !!content, parseContent });

  try {
    if (!filename && !filePath && !content) {
      console.error('[DocumentParser] 缺少必要参数');
      return {
        success: false,
        error: '缺少必要参数: filename、filePath 或 content 至少需要一个',
      };
    }

    let actualFilePath = filePath;
    let actualFilename = filename;

    if (filePath && filename) {
      try {
        const stats = await fs.stat(filePath);
        if (stats.isDirectory()) {
          actualFilePath = path.join(filePath, filename);
          console.log(`[DocumentParser] filePath 是目录，拼接完整路径: ${actualFilePath}`);
          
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
        console.log(`[DocumentParser] 无法检查路径，使用原始 filePath: ${filePath}`);
      }
    }

    const ext = path.extname(actualFilename || actualFilePath || '').toLowerCase();
    const baseName = path.basename(actualFilename || actualFilePath || '');
    
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
    const category = FILE_CATEGORIES[ext] || 'unknown';

    console.log(`[DocumentParser] 文件信息: ${baseName}, 类型: ${ext}, MIME: ${mimeType}, 分类: ${category}`);

    const result: Record<string, any> = {
      success: true,
      filename: actualFilename || baseName,
      filePath: actualFilePath || null,
      extension: ext || null,
      mimeType,
      category,
      isSupported: !!MIME_TYPES[ext],
    };

    if (actualFilePath) {
      try {
        const stats = await fs.stat(actualFilePath);
        if (stats.isDirectory()) {
          return {
            success: false,
            error: `路径 ${actualFilePath} 是目录而不是文件`,
            hint: '请提供具体的文件路径，而不是目录路径',
            filename: actualFilename || baseName,
            filePath: actualFilePath,
            extension: ext || null,
            mimeType,
            category,
            isDirectory: true,
          };
        }
        result.fileSize = stats.size;
        result.fileSizeFormatted = formatFileSize(stats.size);
        result.createdAt = stats.birthtime;
        result.modifiedAt = stats.mtime;
        console.log(`[DocumentParser] 文件大小: ${result.fileSizeFormatted}`);
      } catch (statError) {
        console.error('[DocumentParser] 文件访问失败:', statError);
        result.fileAccessError = `无法访问文件: ${statError instanceof Error ? statError.message : '未知错误'}`;
      }
    }

    if (parseContent || content) {
      console.log(`[DocumentParser] 开始解析内容...`);
      result.parsed = await parseDocumentContent(actualFilePath, content, ext);
      console.log(`[DocumentParser] 解析完成:`, {
        hasError: !!result.parsed.error,
        textLength: result.parsed.text?.length || 0,
        pages: result.parsed.pages,
      });
    }

    const duration = Date.now() - startTime;
    console.log(`[DocumentParser] 执行完成, 耗时: ${duration}ms`);

    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[DocumentParser] 执行失败, 耗时: ${duration}ms:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '文件解析失败',
    };
  }
};

async function parseDocumentContent(
  filePath: string | undefined, 
  content: string | undefined, 
  ext: string
): Promise<Record<string, any>> {
  let buffer: Buffer | null = null;
  
  if (content) {
    buffer = Buffer.from(content, 'base64');
  } else if (filePath) {
    try {
      const stats = await fs.stat(filePath);
      if (stats.isDirectory()) {
        return { 
          error: `路径 ${filePath} 是目录而不是文件`,
          hint: '请提供具体的文件路径，而不是目录路径'
        };
      }
      buffer = await fs.readFile(filePath);
    } catch (error) {
      return { 
        error: `无法读取文件 ${filePath}: ${error instanceof Error ? error.message : '未知错误'}` 
      };
    }
  }

  if (!buffer) {
    return { error: '无法读取文件内容' };
  }

  switch (ext) {
    case '.pdf':
      return await parsePDF(buffer);
    case '.docx':
    case '.doc':
      return await parseDOCX(buffer);
    case '.txt':
    case '.md':
      return await parseTXT(buffer);
    case '.csv':
      return await parseCSV(buffer);
    case '.json':
      return await parseJSON(buffer);
    default:
      return { 
        text: buffer.toString('utf-8'),
        note: '使用默认 UTF-8 编码读取' 
      };
  }
}

async function parsePDF(buffer: Buffer): Promise<Record<string, any>> {
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const uint8Array = new Uint8Array(buffer);
    const pdfDocument = await pdfjsLib.getDocument(uint8Array).promise;
    
    let fullText = '';
    const pages: string[] = [];
    
    for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum++) {
      const page = await pdfDocument.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      
      pages.push(pageText);
      fullText += pageText + '\n\n';
    }
    
    await pdfDocument.destroy();
    
    if (fullText.trim().length < 10) {
      return {
        text: '',
        pages: pdfDocument.numPages,
        warning: '此PDF可能是图片扫描件，无法直接提取文本。建议使用OCR工具转换。',
      };
    }
    
    return {
      text: fullText.trim(),
      pages: pdfDocument.numPages,
      pageTexts: pages,
    };
  } catch (error) {
    return {
      error: `PDF解析失败: ${error instanceof Error ? error.message : '未知错误'}`,
    };
  }
}

async function parseDOCX(buffer: Buffer): Promise<Record<string, any>> {
  try {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    
    return {
      text: result.value,
      messages: result.messages,
    };
  } catch (error) {
    return {
      error: `DOCX解析失败: ${error instanceof Error ? error.message : '未知错误'}`,
      hint: '请确保已安装 mammoth: npm install mammoth',
    };
  }
}

async function parseTXT(buffer: Buffer): Promise<Record<string, any>> {
  try {
    const detectedEncoding = chardet.detect(buffer);
    const content = buffer.toString((detectedEncoding as BufferEncoding) || 'utf-8');
    
    return {
      text: content,
      encoding: detectedEncoding || 'utf-8',
      lineCount: content.split('\n').length,
      charCount: content.length,
    };
  } catch (error) {
    return {
      text: buffer.toString('utf-8'),
      encoding: 'utf-8',
      warning: '编码检测失败，使用 UTF-8 读取',
    };
  }
}

async function parseCSV(buffer: Buffer): Promise<Record<string, any>> {
  return new Promise((resolve) => {
    const results: any[] = [];
    const stream = Readable.from(buffer);
    
    stream
      .pipe(csvParser())
      .on('data', (data) => results.push(data))
      .on('end', () => {
        resolve({
          text: JSON.stringify(results, null, 2),
          rowCount: results.length,
          columns: results.length > 0 ? Object.keys(results[0]) : [],
          data: results.slice(0, 100),
        });
      })
      .on('error', (error) => {
        resolve({
          error: `CSV解析失败: ${error.message}`,
        });
      });
  });
}

async function parseJSON(buffer: Buffer): Promise<Record<string, any>> {
  try {
    const content = buffer.toString('utf-8');
    const parsed = JSON.parse(content);
    
    return {
      text: JSON.stringify(parsed, null, 2),
      dataType: Array.isArray(parsed) ? 'array' : typeof parsed,
      itemCount: Array.isArray(parsed) ? parsed.length : undefined,
      keyCount: typeof parsed === 'object' && parsed !== null ? Object.keys(parsed).length : undefined,
      data: parsed,
    };
  } catch (error) {
    return {
      error: `JSON解析失败: ${error instanceof Error ? error.message : '未知错误'}`,
    };
  }
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
