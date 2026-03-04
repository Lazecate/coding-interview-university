import { Client, Domain } from '@larksuiteoapi/node-sdk';
import type { 
  FeishuBotConfig, 
  FeishuSendMessageResponse,
  FeishuDocumentResponse
} from './types.js';

/**
 * 飞书客户端封装
 * 基于官方 SDK 提供简洁的 API 接口
 */
export class FeishuClient {
  private client: Client;
  private config: FeishuBotConfig;

  constructor(config: FeishuBotConfig) {
    this.config = config;
    this.client = new Client({
      appId: config.appId,
      appSecret: config.appSecret,
      domain: Domain.Feishu,
    });
  }

  /**
   * 发送文本消息
   */
  async sendTextMessage(
    receiveId: string, 
    receiveIdType: 'open_id' | 'chat_id', 
    text: string
  ): Promise<FeishuSendMessageResponse> {
    try {
      const response = await this.client.im.message.create({
        params: {
          receive_id_type: receiveIdType,
        },
        data: {
          receive_id: receiveId,
          msg_type: 'text',
          content: JSON.stringify({ text }),
        },
      });
      
      return {
        code: response.code ?? -1,
        msg: response.msg ?? 'unknown error',
        data: response.data ? { message_id: response.data.message_id ?? '' } : undefined,
      };
    } catch (error) {
      console.error('[FeishuClient] Send text message error:', error);
      throw error;
    }
  }

  /**
   * 发送富文本消息
   */
  async sendPostMessage(
    receiveId: string, 
    receiveIdType: 'open_id' | 'chat_id', 
    postContent: Record<string, unknown>
  ): Promise<FeishuSendMessageResponse> {
    try {
      const response = await this.client.im.message.create({
        params: {
          receive_id_type: receiveIdType,
        },
        data: {
          receive_id: receiveId,
          msg_type: 'post',
          content: JSON.stringify({ post: postContent }),
        },
      });
      
      return {
        code: response.code ?? -1,
        msg: response.msg ?? 'unknown error',
        data: response.data ? { message_id: response.data.message_id ?? '' } : undefined,
      };
    } catch (error) {
      console.error('[FeishuClient] Send post message error:', error);
      throw error;
    }
  }

  /**
   * 发送卡片消息
   */
  async sendInteractiveCard(
    receiveId: string,
    receiveIdType: 'open_id' | 'chat_id',
    cardContent: Record<string, unknown>
  ): Promise<FeishuSendMessageResponse> {
    try {
      const contentStr = JSON.stringify(cardContent);
      console.log(`[FeishuClient] sendInteractiveCard to ${receiveId} (${receiveIdType})`);
      console.log(`[FeishuClient] Card content:`, contentStr);

      const response = await this.client.im.message.create({
        params: {
          receive_id_type: receiveIdType,
        },
        data: {
          receive_id: receiveId,
          msg_type: 'interactive',
          content: contentStr,
        },
      });
      
      if (response.code !== 0) {
        console.error(`[FeishuClient] sendInteractiveCard failed: code=${response.code}, msg=${response.msg}`);
      }
      
      return {
        code: response.code ?? -1,
        msg: response.msg ?? 'unknown error',
        data: response.data ? { message_id: response.data.message_id ?? '' } : undefined,
      };
    } catch (error) {
      console.error('[FeishuClient] Send card message error:', error);
      throw error;
    }
  }

  /**
   * 将 Markdown 表格转换为纯文本格式
   * 飞书的 Markdown 转换 API 对表格支持有限，需要转换为纯文本
   * @param content 原始 Markdown 内容
   * @returns 处理后的内容
   */
  private convertMarkdownTablesToText(content: string): string {
    // 匹配 Markdown 表格的正则表达式
    // 表格格式：
    // | 列1 | 列2 | 列3 |
    // |-----|-----|-----|
    // | 值1 | 值2 | 值3 |
    const tableRegex = /(\|[^\n]+\|\n)+(\|[-:| ]+\|\n)(\|[^\n]+\|\n?)+/g;
    
    return content.replace(tableRegex, (tableMatch) => {
      const lines = tableMatch.trim().split('\n');
      if (lines.length < 2) return tableMatch;
      
      // 解析表格
      const rows: string[][] = [];
      for (const line of lines) {
        // 跳过分隔行
        if (line.match(/^\|[-:| ]+\|$/)) continue;
        
        // 解析单元格
        const cells = line
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map(cell => cell.trim());
        
        if (cells.length > 0) {
          rows.push(cells);
        }
      }
      
      if (rows.length === 0) return tableMatch;
      
      // 转换为纯文本格式
      let textOutput = '\n**表格内容：**\n```\n';
      for (const row of rows) {
        textOutput += row.join(' | ') + '\n';
      }
      textOutput += '```\n';
      
      return textOutput;
    });
  }

  /**
   * 创建飞书文档
   * 流程：先创建文档获取 document_id，再将 Markdown 内容转换为文档块并插入
   */
  async createDocument(title: string, content: string, folderToken?: string): Promise<FeishuDocumentResponse> {
    try {
      console.log('[FeishuClient] Creating document:', title, 'content length:', content.length);
      
      // 第一步：创建文档（仅标题）
      const createData: any = {
        title: title,
      };
      
      // 如果指定了文件夹，添加 folder_token
      if (folderToken) {
        createData.folder_token = folderToken;
      }
      
      const createResponse = await this.client.docx.v1.document.create({
        data: createData,
      } as any);
      
      if (createResponse.code !== 0) {
        console.error('[FeishuClient] Create document failed:', createResponse.code, createResponse.msg);
        return {
          code: createResponse.code ?? -1,
          msg: createResponse.msg ?? 'unknown error',
        };
      }
      
      const documentId = createResponse.data?.document?.document_id;
      if (!documentId) {
        console.error('[FeishuClient] No document_id in response');
        return {
          code: -1,
          msg: 'No document_id in response',
        };
      }
      
      console.log('[FeishuClient] Document created successfully, ID:', documentId);
      
      // 第二步：使用 Markdown 转换 API 添加内容 blocks
      if (content && content.trim()) {
        const blockSuccess = await this.createBlocksFromMarkdown(documentId, content);
        if (!blockSuccess) {
          console.warn('[FeishuClient] Failed to create blocks, but document was created');
        }
      } else {
        console.warn('[FeishuClient] Content is empty, skipping block creation');
      }
      
      return {
        code: 0,
        msg: 'success',
        data: {
          token: documentId,
          obj_token: documentId,
        },
      };
    } catch (error) {
      console.error('[FeishuClient] Create document error:', error);
      throw error;
    }
  }

  /**
   * 将 Markdown 内容转换为文档块并插入到文档中
   * @param documentId 文档 ID
   * @param content Markdown 格式的内容
   */
  async createBlocksFromMarkdown(documentId: string, content: string): Promise<boolean> {
    try {
      console.log('[FeishuClient] Converting Markdown to blocks, content length:', content.length);

      // 预处理：将 Markdown 表格转换为纯文本格式
      // 飞书的 Markdown 转换 API 对表格支持有限，需要特殊处理
      const processedContent = this.convertMarkdownTablesToText(content);
      
      if (processedContent !== content) {
        console.log('[FeishuClient] Tables converted to text format');
      }

      // 第一步：调用转换 API 将 Markdown 转换为文档块
      // 使用 SDK 的底层请求方法
      const convertResponse: any = await this.client.request({
        method: 'POST',
        url: '/open-apis/docx/v1/documents/blocks/convert',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
        data: {
          content_type: 'markdown',
          content: processedContent,
        },
      });
      
      console.log('[FeishuClient] Convert API response:', {
        code: convertResponse.code,
        msg: convertResponse.msg,
        hasData: !!convertResponse.data,
        dataKeys: convertResponse.data ? Object.keys(convertResponse.data) : [],
      });
      
      if (convertResponse.code !== 0) {
        console.error('[FeishuClient] Markdown conversion failed:', {
          code: convertResponse.code,
          msg: convertResponse.msg,
          error: convertResponse.error,
          fullResponse: JSON.stringify(convertResponse).substring(0, 500),
        });
        return false;
      }
      
      const blocks = convertResponse.data?.blocks;
      if (!blocks || blocks.length === 0) {
        console.warn('[FeishuClient] No blocks returned from conversion, data:', convertResponse.data);
        return false;
      }
      
      console.log('[FeishuClient] Converted to', blocks.length, 'blocks');
      
      // 统计所有 block_type
      const blockTypeCounts = blocks.reduce((acc: any, block: any) => {
        acc[block.block_type] = (acc[block.block_type] || 0) + 1;
        return acc;
      }, {});
      console.log('[FeishuClient] Block types:', blockTypeCounts);
      
      // 使用 first_level_block_ids 来保持顶级块的正确顺序
      const firstLevelBlockIds = convertResponse.data?.first_level_block_ids || [];
      console.log('[FeishuClient] First level blocks:', firstLevelBlockIds.length);
      
      // 不能作为顶级块的块类型
      // 根据飞书文档，以下块类型不可作为子块被添加或仅支持查询：
      // - Page (1): 一篇文档有且只有一个页面块
      // - Diagram (21): 不支持
      // - GridColumn (25): 只能通过更新块接口添加
      // - Mindnote (29): 不支持
      // - View (33): 在添加文件块时自动生成
      // - 源同步块 (49): 仅支持查询
      // - 引用同步块 (50): 仅支持查询
      // - AI 模板 (52): 仅支持查询
      // - 未支持 (999): 无效操作
      const UNSUPPORTED_CREATE_TYPES = new Set([1, 21, 25, 29, 33, 49, 50, 52, 999]);
      
      // Table (31) 和 TableCell (32) 需要特殊处理
      const TABLE_RELATED_TYPES = new Set([31, 32]);
      
      // 过滤掉不能作为顶级块的块类型
      const validRootBlockIds = firstLevelBlockIds.filter((id: string) => {
        const block = blocks.find((b: any) => b.block_id === id);
        if (!block) return false;
        const isValid = !UNSUPPORTED_CREATE_TYPES.has(block.block_type);
        if (!isValid) {
          console.log('[FeishuClient] Filtering unsupported block type:', {
            block_id: id,
            block_type: block.block_type,
          });
        }
        return isValid;
      });
      
      console.log('[FeishuClient] Valid root blocks:', validRootBlockIds.length);
      
      // 为所有块生成临时 ID
      const blockIdToTempId = new Map<string, string>();
      blocks.forEach((block: any, index: number) => {
        blockIdToTempId.set(block.block_id, `block_${index}`);
      });
      
      // 顶级块的临时 ID 列表
      const rootBlockIds = validRootBlockIds.map((id: string) => blockIdToTempId.get(id));
      
      console.log('[FeishuClient] Root blocks:', rootBlockIds.length);
      
      // 构建 descendants：只包含有效顶级块及其子块（排除 TableCell）
      const descendants: any[] = [];
      const addedBlocks = new Set<string>();
      
      // 递归添加块及其子块
      const addBlockAndChildren = (blockId: string) => {
        if (addedBlocks.has(blockId)) return;
        addedBlocks.add(blockId);
        
        const block = blocks.find((b: any) => b.block_id === blockId);
        if (!block) {
          console.log('[FeishuClient] WARNING: Block not found in blocks array:', blockId);
          return;
        }
        
        // 跳过不支持的块类型（不包括 Table 和 TableCell）
        if (UNSUPPORTED_CREATE_TYPES.has(block.block_type)) {
          console.log('[FeishuClient] Skipping unsupported block type:', {
            block_id: blockId,
            block_type: block.block_type,
          });
          return;
        }
        
        // Table 块需要特殊处理
        if (block.block_type === 31) {
          // 移除 parent_id, merge_info, children, cells
          const { parent_id, merge_info, children, ...blockWithoutParent } = block;
          
          // 处理 table 属性
          let table = blockWithoutParent.table;
          if (table) {
            const { merge_info: _, cells: __, ...tableWithoutReadonly } = table;
            table = tableWithoutReadonly;
            
            // 移除 property 中的 merge_info
            if (table.property && table.property.merge_info) {
              const { merge_info: ___, ...propertyWithoutMergeInfo } = table.property;
              table = {
                ...table,
                property: propertyWithoutMergeInfo,
              };
            }
          }
          
          // 调试：打印 Table 块的结构
          console.log('[FeishuClient] Table block structure:', {
            block_id: blockIdToTempId.get(block.block_id),
            has_table: !!table,
            table_keys: table ? Object.keys(table) : [],
            table_property: table?.property,
          });
          
          descendants.push({
            ...blockWithoutParent,
            block_id: blockIdToTempId.get(block.block_id),
            ...(table ? { table } : {}),
            children: [], // Table 的 children 是只读的
          });
          
          // 递归处理 TableCell（但不添加到 descendants）
          (children || []).forEach((childId: string) => {
            const childBlock = blocks.find((b: any) => b.block_id === childId);
            if (childBlock && childBlock.block_type === 32) {
              // 处理 TableCell 的子块
              (childBlock.children || []).forEach((grandchildId: string) => {
                addBlockAndChildren(grandchildId);
              });
            }
          });
          return;
        }
        
        // TableCell 块不添加到 descendants，但处理其子块
        if (block.block_type === 32) {
          (block.children || []).forEach((childId: string) => {
            addBlockAndChildren(childId);
          });
          return;
        }
        
        // 移除 parent_id 和 merge_info
        const { parent_id, merge_info, children, ...blockWithoutParent } = block;
        
        // 转换 children 中的 block_id 为临时 ID
        const childrenIds = (children || []).map((childId: string) => 
          blockIdToTempId.get(childId) || childId
        );
        
        descendants.push({
          ...blockWithoutParent,
          block_id: blockIdToTempId.get(block.block_id),
          children: childrenIds,
        });
        
        // 递归添加子块
        (children || []).forEach((childId: string) => {
          addBlockAndChildren(childId);
        });
      };
      
      // 按照顶级块的顺序添加块
      validRootBlockIds.forEach((blockId: string) => {
        addBlockAndChildren(blockId);
      });
      
      // 使用 documentBlockDescendant 接口插入块
      const BATCH_SIZE = 1000;
      let allSuccess = true;
      
      for (let i = 0; i < descendants.length; i += BATCH_SIZE) {
        const batch = descendants.slice(i, i + BATCH_SIZE);
        
        // 调试：打印第一个 block 的结构
        if (i === 0) {
          console.log('[FeishuClient] First descendant structure:', {
            block_id: batch[0].block_id,
            block_type: batch[0].block_type,
            keys: Object.keys(batch[0]),
            children: batch[0].children,
          });
          console.log('[FeishuClient] Children ID count:', rootBlockIds.length);
          console.log('[FeishuClient] First 3 children IDs:', rootBlockIds.slice(0, 3));
          console.log('[FeishuClient] Total descendants:', descendants.length);
          
          // 检查 Table 块的 children 类型
          const tableBlocks = descendants.filter((d: any) => d.block_type === 31);
          if (tableBlocks.length > 0) {
            console.log('[FeishuClient] Table blocks count:', tableBlocks.length);
            tableBlocks.forEach((t: any) => {
              const childBlocks = (t.children || []).slice(0, 3).map((childId: string) => {
                const child = descendants.find((d: any) => d.block_id === childId);
                return {
                  block_id: childId,
                  block_type: child?.block_type,
                };
              });
              console.log('[FeishuClient] Table block:', t.block_id, 'children_count:', t.children?.length, 'first_3_children:', JSON.stringify(childBlocks));
            });
          }
          
          // 检查所有 children ID 是否都在 descendants 中
          const descendantIds = new Set(descendants.map((d: any) => d.block_id));
          const missingChildren: string[] = [];
          descendants.forEach((d: any) => {
            (d.children || []).forEach((childId: string) => {
              if (!descendantIds.has(childId)) {
                missingChildren.push(childId);
              }
            });
          });
          if (missingChildren.length > 0) {
            console.log('[FeishuClient] WARNING: Some children IDs not in descendants:', missingChildren.slice(0, 10));
          }
          
          console.log('[FeishuClient] Sample descendants with children:', 
            descendants.filter((d: any) => d.children && d.children.length > 0).slice(0, 3)
          );
        }
        
        const response = await this.client.docx.v1.documentBlockDescendant.create({
          path: {
            document_id: documentId,
            block_id: documentId,
          },
          data: {
            children_id: rootBlockIds,
            descendants: batch,
          },
        } as any);
        
        if (response.code !== 0) {
          const err = (response as any).error || {};
          console.error(`[FeishuClient] Batch failed:`, {
            code: response.code,
            msg: response.msg,
            fieldViolations: err.field_violations,
            helps: err.helps,
          });
          allSuccess = false;
        }
      }
      
      return allSuccess;
    } catch (error: any) {
      console.error('[FeishuClient] Create blocks from Markdown error:', {
        message: error.message,
        code: error.code,
        response: error.response?.data || error.response,
        stack: error.stack?.substring(0, 200),
      });
      // 如果转换失败，回退到原来的简单文本块创建方式
      console.warn('[FeishuClient] Falling back to simple text block creation');
      return await this.createBlocks(documentId, documentId, content);
    }
  }

  /**
   * 创建文档内容块
   * @param documentId 文档 ID
   * @param blockId 块 ID（文档根块 ID 与文档 ID 相同）
   * @param content 内容文本
   */
  async createBlocks(documentId: string, blockId: string, content: string): Promise<boolean> {
    try {
      // 将内容按段落分割
      const paragraphs = content.split('\n').filter(p => p.trim());
      
      if (paragraphs.length === 0) {
        return false;
      }
      
      // 构建块的 children 结构
      const children = paragraphs.map(para => ({
        block_type: 2,
        text: {
          elements: [
            {
              text_run: {
                content: para.trim(),
              },
            },
          ],
          style: {},
        },
      }));
      
      // 分批处理，避免单次请求过大
      const BATCH_SIZE = 50;
      let allSuccess = true;
      
      for (let i = 0; i < children.length; i += BATCH_SIZE) {
        const batch = children.slice(i, i + BATCH_SIZE);
        
        const response = await this.client.docx.v1.documentBlockChildren.create({
          path: {
            document_id: documentId,
            block_id: blockId,
          },
          data: {
            children: batch,
          },
        } as any);
        
        if (response.code !== 0) {
          console.error('[FeishuClient] Batch create blocks failed:', response.msg);
          allSuccess = false;
        }
      }
      
      return allSuccess;
    } catch (error) {
      console.error('[FeishuClient] Create blocks error:', error);
      return false;
    }
  }

  /**
   * 回复消息（针对特定消息回复）
   */
  async replyMessage(
    messageId: string, 
    msgType: 'text' | 'post' | 'interactive', 
    content: string
  ): Promise<FeishuSendMessageResponse> {
    try {
      const response = await this.client.im.message.reply({
        path: {
          message_id: messageId,
        },
        data: {
          msg_type: msgType,
          content: content,
        },
      });
      
      return {
        code: response.code ?? -1,
        msg: response.msg ?? 'unknown error',
        data: response.data ? { message_id: response.data.message_id ?? '' } : undefined,
      };
    } catch (error) {
      console.error('[FeishuClient] Reply message error:', error);
      throw error;
    }
  }

  /**
   * 获取用户信息
   */
  async getUserInfo(openId: string): Promise<{ code: number; data?: { name: string; avatar_url: string } }> {
    try {
      const response = await this.client.contact.user.get({
        params: {
          user_id_type: 'open_id',
        },
        path: {
          user_id: openId,
        },
      }) as any;
      
      const userData = response.data?.user;
      const avatar = typeof userData?.avatar === 'string' 
        ? userData.avatar 
        : userData?.avatar?.avatar_origin || userData?.avatar?.avatar_240 || '';
      
      return {
        code: response.code ?? -1,
        data: userData 
          ? { name: userData.name ?? '', avatar_url: avatar }
          : undefined,
      };
    } catch (error) {
      console.error('[FeishuClient] Get user info error:', error);
      throw error;
    }
  }

  /**
   * 获取群聊信息
   */
  async getChatInfo(chatId: string): Promise<{ code: number; data?: { name: string } }> {
    try {
      const response = await this.client.im.chat.get({
        path: {
          chat_id: chatId,
        },
      });
      
      return {
        code: response.code ?? -1,
        data: response.data 
          ? { name: response.data.name ?? '' }
          : undefined,
      };
    } catch (error) {
      console.error('[FeishuClient] Get chat info error:', error);
      throw error;
    }
  }

  /**
   * 获取云文档内容
   */
  async getDocumentContent(documentToken: string): Promise<{ code: number; data?: { content: string }; msg?: string }> {
    try {
      // 新版文档（docx）使用 raw_content 接口获取纯文本
      const response = await this.client.docx.v1.document.rawContent({
        path: {
          document_id: documentToken,
        },
      });
      
      if (response.code !== 0 || !response.data?.content) {
        return {
          code: response.code ?? -1,
          msg: response.msg || 'Failed to get document content',
        };
      }
      
      // 清理文档内容（移除 Markdown 符号和多余空白）
      const cleanedContent = this.cleanDocumentContent(response.data.content);
      
      return {
        code: 0,
        msg: 'success',
        data: { content: cleanedContent },
      };
    } catch (error) {
      console.error('[FeishuClient] Get document content error:', error);
      throw error;
    }
  }

  /**
   * 清理文档内容
   * 移除 Markdown 符号、LaTeX 格式、多余的空格、换行符等
   */
  private cleanDocumentContent(content: string): string {
    if (!content) return '';
    
    let cleaned = content;
    
    // 移除 LaTeX 格式（如 \boxed{}, \text{}, \frac{} 等）
    cleaned = cleaned.replace(/\\boxed\{[^}]*\}/g, '');
    cleaned = cleaned.replace(/\\text\{[^}]*\}/g, '');
    cleaned = cleaned.replace(/\\frac\{[^}]*\}\{[^}]*\}/g, '');
    cleaned = cleaned.replace(/\\[a-zA-Z]+\{[^}]*\}/g, '');
    cleaned = cleaned.replace(/\\[a-zA-Z]+/g, '');
    
    // 移除 Markdown 标题符号（# ## ###）
    cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');
    
    // 移除 Markdown 粗体符号（**text**）
    cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, '$1');
    
    // 移除 Markdown 斜体符号（*text*）
    cleaned = cleaned.replace(/\*(.*?)\*/g, '$1');
    
    // 移除 Markdown 删除线符号（~~text~~）
    cleaned = cleaned.replace(/~~(.*?)~~/g, '$1');
    
    // 移除 Markdown 代码块符号（```code```）
    cleaned = cleaned.replace(/```[\s\S]*?```/g, (match) => {
      return match.replace(/```\w*\n?|```/g, '');
    });
    
    // 移除 Markdown 行内代码符号（`code`）
    cleaned = cleaned.replace(/`(.*?)`/g, '$1');
    
    // 移除 Markdown 链接格式 [text](url)，保留 URL
    cleaned = cleaned.replace(/\[(.*?)\]\((.*?)\)/g, '$1 ($2)');
    
    // 移除 Markdown 图片格式，保留 URL
    cleaned = cleaned.replace(/!\[(.*?)\]\((.*?)\)/g, '[图片: $2]');
    
    // 移除 Markdown 引用符号（>）
    cleaned = cleaned.replace(/^>\s+/gm, '');
    
    // 移除 Markdown 分割线（--- 或 ***）
    cleaned = cleaned.replace(/^[-*]{3,}\s*$/gm, '');
    
    // 移除其他可能导致 JSON 解析错误的特殊字符
    // 移除未转义的反斜杠（除了已经转义的）
    cleaned = cleaned.replace(/\\(?![{}\\])/g, '');
    
    // 移除连续的空行
    cleaned = cleaned.replace(/\n\s*\n\s*\n/g, '\n\n');
    
    // 移除行首行尾的空格
    cleaned = cleaned.split('\n').map(line => line.trim()).join('\n');
    
    // 移除开头和结尾的空白
    cleaned = cleaned.trim();
    
    // 移除多余的空格（将多个空格替换为单个空格）
    cleaned = cleaned.replace(/[ \t]+/g, ' ');
    
    return cleaned;
  }

  /**
   * 获取客户端实例（供高级使用）
   */
  getClient(): Client {
    return this.client;
  }

  /**
   * 获取配置
   */
  getConfig(): FeishuBotConfig {
    return this.config;
  }
}

export function createFeishuClient(config: FeishuBotConfig): FeishuClient {
  return new FeishuClient(config);
}
