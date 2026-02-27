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
      const response = await this.client.im.message.create({
        params: {
          receive_id_type: receiveIdType,
        },
        data: {
          receive_id: receiveId,
          msg_type: 'interactive',
          content: JSON.stringify(cardContent),
        },
      });
      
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
   * 创建飞书文档
   * 流程：先创建文档获取 document_id，再添加内容 blocks
   */
  async createDocument(title: string, content: string, folderToken?: string): Promise<FeishuDocumentResponse> {
    try {
      console.log('[FeishuClient] createDocument called with:');
      console.log('  - title:', title);
      console.log('  - content length:', content.length);
      console.log('  - content preview:', content.substring(0, 100));
      console.log('  - folderToken:', folderToken || 'none');
      
      // 第一步：创建文档（仅标题）
      const createData: any = {
        title: title,
      };
      
      // 如果指定了文件夹，添加 folder_token
      if (folderToken) {
        createData.folder_token = folderToken;
      }
      
      console.log('[FeishuClient] Calling docx.v1.document.create with data:', JSON.stringify(createData));
      
      const createResponse = await this.client.docx.v1.document.create({
        data: createData,
      } as any);
      
      console.log('[FeishuClient] Create document response - code:', createResponse.code, 'msg:', createResponse.msg);
      console.log('[FeishuClient] Response data:', JSON.stringify(createResponse.data));
      
      if (createResponse.code !== 0) {
        console.error('[FeishuClient] Create document failed with code:', createResponse.code, 'msg:', createResponse.msg);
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
      
      console.log('[FeishuClient] Document created successfully with ID:', documentId);
      
      // 第二步：添加内容 blocks
      if (content && content.trim()) {
        console.log('[FeishuClient] Starting to add content blocks...');
        const blockSuccess = await this.createBlocks(documentId, documentId, content);
        if (!blockSuccess) {
          console.warn('[FeishuClient] Failed to create blocks, but document was created');
        }
      } else {
        console.warn('[FeishuClient] Content is empty or whitespace, skipping block creation');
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
   * 创建文档内容块
   * @param documentId 文档 ID
   * @param blockId 块 ID（文档根块 ID 与文档 ID 相同）
   * @param content 内容文本
   */
  async createBlocks(documentId: string, blockId: string, content: string): Promise<boolean> {
    try {
      console.log('[FeishuClient] Creating blocks for document:', documentId, 'block:', blockId, 'content length:', content.length);
      
      // 将内容按段落分割
      const paragraphs = content.split('\n').filter(p => p.trim());
      
      if (paragraphs.length === 0) {
        console.warn('[FeishuClient] No valid paragraphs to add');
        return false;
      }
      
      console.log('[FeishuClient] Paragraphs count:', paragraphs.length);
      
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
      
      console.log('[FeishuClient] Calling documentBlockChildren.create with children count:', children.length);
      console.log('[FeishuClient] First child sample:', JSON.stringify(children[0]).slice(0, 200));
      
      // 分批处理，避免单次请求过大
      const BATCH_SIZE = 50;
      let allSuccess = true;
      
      for (let i = 0; i < children.length; i += BATCH_SIZE) {
        const batch = children.slice(i, i + BATCH_SIZE);
        console.log(`[FeishuClient] Processing batch ${Math.floor(i / BATCH_SIZE) + 1}, size: ${batch.length}`);
        
        const response = await this.client.docx.v1.documentBlockChildren.create({
          path: {
            document_id: documentId,
            block_id: blockId,
          },
          data: {
            children: batch,
          },
        } as any);
        
        console.log(`[FeishuClient] Batch ${Math.floor(i / BATCH_SIZE) + 1} response - code:`, response.code, 'msg:', response.msg);
        
        if (response.code !== 0) {
          console.error(`[FeishuClient] Batch ${Math.floor(i / BATCH_SIZE) + 1} failed:`, response.msg);
          console.error(`[FeishuClient] Response data:`, JSON.stringify(response.data));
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
      console.log(`[FeishuClient] Getting document content for token: ${documentToken}`);
      
      // 新版文档（docx）使用 raw_content 接口获取纯文本
      const response = await this.client.docx.v1.document.rawContent({
        path: {
          document_id: documentToken,
        },
      });
      
      console.log(`[FeishuClient] Document response code: ${response.code}, content length: ${response.data?.content?.length || 0}`);
      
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
