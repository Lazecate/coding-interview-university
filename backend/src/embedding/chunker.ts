/**
 * 文本分块器
 * 将长文本切分为适合 embedding 的小块
 */

export interface ChunkOptions {
  /** 每块的目标字符数（约等于 token 数 * 2 对中文） */
  chunkSize?: number;
  /** 块之间的重叠字符数 */
  overlap?: number;
}

const DEFAULT_CHUNK_SIZE = 512;
const DEFAULT_OVERLAP = 64;

/**
 * 将文本按段落优先、句子次之的方式分块
 */
export function chunkText(text: string, options?: ChunkOptions): string[] {
  const chunkSize = options?.chunkSize || DEFAULT_CHUNK_SIZE;
  const overlap = options?.overlap || DEFAULT_OVERLAP;

  if (!text || text.trim().length === 0) return [];
  if (text.length <= chunkSize) return [text.trim()];

  // 按段落分割
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0);

  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    const trimmed = para.trim();

    if (current.length + trimmed.length + 1 <= chunkSize) {
      current = current ? `${current}\n\n${trimmed}` : trimmed;
    } else {
      // 当前段落加上去会超限
      if (current.length > 0) {
        chunks.push(current);
        // 保留重叠部分
        const overlapText = current.slice(-overlap);
        current = overlapText;
      }

      if (trimmed.length <= chunkSize) {
        current = current ? `${current}\n\n${trimmed}` : trimmed;
      } else {
        // 单个段落就超过了 chunkSize，按句子分割
        if (current.length > 0) {
          chunks.push(current);
          current = '';
        }
        const subChunks = chunkBySentence(trimmed, chunkSize, overlap);
        chunks.push(...subChunks.slice(0, -1));
        current = subChunks[subChunks.length - 1] || '';
      }
    }
  }

  if (current.trim().length > 0) {
    chunks.push(current.trim());
  }

  return chunks.filter((c) => c.length > 0);
}

/**
 * 按句子分割长段落
 */
function chunkBySentence(text: string, chunkSize: number, overlap: number): string[] {
  // 支持中英文句号、问号、感叹号
  const sentences = text.split(/(?<=[。！？.!?\n])\s*/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (current.length + sentence.length <= chunkSize) {
      current += sentence;
    } else {
      if (current.length > 0) {
        chunks.push(current);
        current = current.slice(-overlap) + sentence;
      } else {
        // 单个句子超过 chunkSize，强制按字数切
        for (let i = 0; i < sentence.length; i += chunkSize - overlap) {
          chunks.push(sentence.slice(i, i + chunkSize));
        }
      }
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}
