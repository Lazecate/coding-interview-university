import type { BuiltinToolFunction } from '../../models/tool.types.js';

export const pdfParser: BuiltinToolFunction = async (input) => {
  const { file, filePath, content, filename } = input as { 
    file?: string; 
    filePath?: string; 
    content?: string;
    filename?: string;
  };

  const startTime = Date.now();
  console.log('[PDFParser] 开始执行:', { 
    hasFile: !!file, 
    filePath,
    filename,
    hasContent: !!content,
    contentLength: content?.length || file?.length || 0
  });

  try {
    const pdfParse = await import('pdf-parse');
    
    let buffer: Buffer;
    let source: string;
    
    if (content) {
      buffer = Buffer.from(content, 'base64');
      source = 'content(base64)';
      console.log(`[PDFParser] 使用 Base64 内容, 大小: ${buffer.length} bytes`);
    } else if (filePath) {
      const fs = await import('fs');
      const path = await import('path');
      
      let actualFilePath = filePath;
      
      if (filename) {
        try {
          const stats = fs.statSync(filePath);
          if (stats.isDirectory()) {
            actualFilePath = path.join(filePath, filename);
            console.log(`[PDFParser] filePath 是目录，拼接完整路径: ${actualFilePath}`);
          }
        } catch (error) {
          console.log(`[PDFParser] 无法检查路径，使用原始 filePath: ${filePath}`);
        }
      }
      
      try {
        const stats = fs.statSync(actualFilePath);
        if (stats.isDirectory()) {
          return {
            success: false,
            error: `路径 ${actualFilePath} 是目录而不是文件`,
            hint: '请提供具体的文件路径，而不是目录路径'
          };
        }
        buffer = fs.readFileSync(actualFilePath);
        source = actualFilePath;
        console.log(`[PDFParser] 读取文件: ${actualFilePath}, 大小: ${buffer.length} bytes`);
      } catch (error) {
        return {
          success: false,
          error: `无法读取文件 ${actualFilePath}: ${error instanceof Error ? error.message : '未知错误'}`
        };
      }
    } else if (file) {
      buffer = Buffer.from(file, 'base64');
      source = 'file(base64)';
      console.log(`[PDFParser] 使用 Base64 文件, 大小: ${buffer.length} bytes`);
    } else {
      console.error('[PDFParser] 缺少必要参数');
      return {
        success: false,
        error: '请提供 file (base64)、filePath 或 content 参数',
      };
    }

    console.log(`[PDFParser] 开始解析 PDF...`);
    const data = await (pdfParse as any).default(buffer);
    
    const duration = Date.now() - startTime;
    console.log(`[PDFParser] 解析完成:`, {
      pages: data.numpages,
      textLength: data.text?.length || 0,
      info: data.info,
      duration: `${duration}ms`
    });

    if (!data.text || data.text.trim().length < 10) {
      console.warn('[PDFParser] 警告: 提取的文本内容很少，可能是图片 PDF');
    }
    
    return {
      success: true,
      text: data.text,
      pages: data.numpages,
      info: data.info,
      metadata: data.metadata,
      _meta: {
        source,
        duration,
        bufferSize: buffer.length,
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[PDFParser] 解析失败, 耗时: ${duration}ms:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'PDF 解析失败',
      hint: '请确保已安装 pdf-parse: npm install pdf-parse',
    };
  }
};
