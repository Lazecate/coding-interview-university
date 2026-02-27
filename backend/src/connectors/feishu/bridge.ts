import { FeishuClient, createFeishuClient } from './client.js';
import type { FeishuBotConfig } from './types.js';

/**
 * 飞书消息桥梁
 * 负责 Agent 与飞书之间的消息传递
 */
class FeishuBridge {
  private clients: Map<string, FeishuClient> = new Map();

  /**
   * 获取或创建飞书客户端
   */
  getClient(agentId: string, config: FeishuBotConfig): FeishuClient {
    const key = `${agentId}`;
    
    if (!this.clients.has(key)) {
      this.clients.set(key, createFeishuClient(config));
    }
    
    return this.clients.get(key)!;
  }

  /**
   * 发送文本消息给用户
   */
  async sendTextMessage(
    agentId: string,
    config: FeishuBotConfig,
    receiveId: string,
    receiveIdType: 'open_id' | 'chat_id',
    text: string
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      const client = this.getClient(agentId, config);
      const response = await client.sendTextMessage(receiveId, receiveIdType, text);
      
      if (response.code === 0) {
        return { success: true, messageId: response.data?.message_id };
      }
      
      return { success: false, error: response.msg };
    } catch (error) {
      console.error('[FeishuMessageBridge] Send text message error:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * 发送富文本消息
   */
  async sendPostMessage(
    agentId: string,
    config: FeishuBotConfig,
    receiveId: string,
    receiveIdType: 'open_id' | 'chat_id',
    postContent: Record<string, unknown>
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      const client = this.getClient(agentId, config);
      const response = await client.sendPostMessage(receiveId, receiveIdType, postContent);
      
      if (response.code === 0) {
        return { success: true, messageId: response.data?.message_id };
      }
      
      return { success: false, error: response.msg };
    } catch (error) {
      console.error('[FeishuMessageBridge] Send post message error:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * 发送卡片消息
   */
  async sendCard(
    agentId: string,
    config: FeishuBotConfig,
    receiveId: string,
    receiveIdType: 'open_id' | 'chat_id',
    cardContent: Record<string, unknown>
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      const client = this.getClient(agentId, config);
      const response = await client.sendInteractiveCard(receiveId, receiveIdType, cardContent);
      
      if (response.code === 0) {
        return { success: true, messageId: response.data?.message_id };
      }
      
      return { success: false, error: response.msg };
    } catch (error) {
      console.error('[FeishuMessageBridge] Send card error:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * 创建飞书文档
   */
  async createDocument(
    agentId: string,
    config: FeishuBotConfig,
    title: string,
    content: string
  ): Promise<{ success: boolean; documentToken?: string; error?: string }> {
    try {
      console.log(`[FeishuBridge] createDocument called with agentId: ${agentId}, title: ${title}, content length: ${content.length}`);
      console.log(`[FeishuBridge] Config domain:`, config.domain, 'folderToken:', config.folderToken || 'none');
      
      const client = this.getClient(agentId, config);
      const response = await client.createDocument(title, content, config.folderToken);
      
      console.log(`[FeishuBridge] createDocument response - code: ${response.code}, msg: ${response.msg}`);
      console.log(`[FeishuBridge] Response data:`, JSON.stringify(response.data));
      
      if (response.code === 0) {
        console.log(`[FeishuBridge] Document created successfully, token: ${response.data?.token}`);
        return { success: true, documentToken: response.data?.token };
      }
      
      console.error(`[FeishuBridge] Document creation failed with code ${response.code}: ${response.msg}`);
      return { success: false, error: response.msg };
    } catch (error) {
      console.error('[FeishuMessageBridge] Create document error:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * 回复用户消息
   */
  async replyMessage(
    agentId: string,
    config: FeishuBotConfig,
    messageId: string,
    msgType: 'text' | 'post' | 'interactive',
    content: string
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      const client = this.getClient(agentId, config);
      const response = await client.replyMessage(messageId, msgType, content);
      
      if (response.code === 0) {
        return { success: true, messageId: response.data?.message_id };
      }
      
      return { success: false, error: response.msg };
    } catch (error) {
      console.error('[FeishuMessageBridge] Reply message error:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * 获取飞书文档内容
   */
  async getDocumentContent(
    agentId: string,
    config: FeishuBotConfig,
    documentToken: string
  ): Promise<{ success: boolean; content?: string; error?: string }> {
    try {
      console.log(`[FeishuBridge] getDocumentContent called with token: ${documentToken}`);
      const client = this.getClient(agentId, config);
      const response = await client.getDocumentContent(documentToken);
      
      console.log(`[FeishuBridge] getDocumentContent response:`, JSON.stringify(response).slice(0, 500));
      
      if (response.code === 0) {
        return { success: true, content: response.data?.content };
      }
      
      return { success: false, error: response.msg };
    } catch (error) {
      console.error('[FeishuMessageBridge] Get document content error:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * 移除客户端缓存
   */
  removeClient(agentId: string): void {
    this.clients.delete(agentId);
  }

  /**
   * 清除所有客户端缓存
   */
  clearClients(): void {
    this.clients.clear();
  }
}

export const feishuMessageBridge = new FeishuBridge();
export { FeishuBridge };
