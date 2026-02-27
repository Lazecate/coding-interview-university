import type { FeishuEventCallback, FeishuMessageEvent } from './types.js';

/**
 * 飞书事件处理器
 * 处理飞书平台推送的各种事件
 */

export type MessageHandler = (
  event: FeishuMessageEvent,
  agentId: string
) => Promise<void>;

export type EventHandler = (
  callback: FeishuEventCallback,
  agentId: string
) => Promise<{ challenge?: string }>;

class FeishuEventHandler {
  private messageHandlers: Map<string, MessageHandler> = new Map();

  /**
   * 注册消息处理器
   */
  onMessage(handler: MessageHandler): void {
    this.messageHandlers.set('default', handler);
  }

  /**
   * 处理事件回调
   */
  async handleEvent(callback: FeishuEventCallback, agentId: string): Promise<{ challenge?: string }> {
    console.log('[FeishuEventHandler] Handling event type:', callback.type);

    if (callback.type === 'url_verification') {
      console.log('[FeishuEventHandler] URL verification challenge:', callback.challenge);
      return { challenge: callback.challenge };
    }

    if (callback.type === 'event_callback') {
      const event = callback.event;
      
      const eventType = (event as unknown as Record<string, unknown>).type as string | undefined;
      
      switch (eventType) {
        case 'im.message.receive_v1':
          await this.handleMessage(event, agentId);
          break;
        
        case 'im.chat.member.bot_added_v1':
          console.log('[FeishuEventHandler] Bot added to chat:', event.chat_id);
          break;
        
        case 'im.chat.member.bot_removed_v1':
          console.log('[FeishuEventHandler] Bot removed from chat:', event.chat_id);
          break;
        
        case 'im.chat.interactive':
          console.log('[FeishuEventHandler] Interactive card event received');
          break;
        
        default:
          console.log('[FeishuEventHandler] Unknown event type:', eventType);
      }
    }

    return {};
  }

  /**
   * 处理接收消息事件
   */
  private async handleMessage(event: FeishuMessageEvent, agentId: string): Promise<void> {
    console.log('[FeishuEventHandler] Received message:', {
      messageId: event.message_id,
      senderOpenId: event.sender?.open_id,
      messageType: event.message_type,
      chatId: event.chat_id,
    });

    const handler = this.messageHandlers.get('default');
    if (handler) {
      try {
        await handler(event, agentId);
      } catch (error) {
        console.error('[FeishuEventHandler] Message handler error:', error);
      }
    } else {
      console.warn('[FeishuEventHandler] No message handler registered');
    }
  }

  /**
   * 解析消息内容
   */
  static parseMessageContent(messageType: string, content: string): unknown {
    try {
      const parsed = JSON.parse(content);
      
      switch (messageType) {
        case 'text':
          return parsed.text || content;
        case 'post':
          return parsed.post || parsed;
        case 'image':
          return { image_key: parsed.image_key };
        case 'file':
          return { file_key: parsed.file_key };
        default:
          return parsed;
      }
    } catch {
      return content;
    }
  }

  /**
   * 获取发送者 Open ID
   */
  static getSenderOpenId(event: FeishuMessageEvent): string | undefined {
    return event.sender?.open_id;
  }

  /**
   * 获取群聊 ID
   */
  static getChatId(event: FeishuMessageEvent): string | undefined {
    return event.chat_id;
  }

  /**
   * 获取消息内容
   */
  static getMessageContent(event: FeishuMessageEvent): string {
    const content = event.body?.content || '';
    return FeishuEventHandler.parseMessageContent(event.message_type, content) as string;
  }
}

export const feishuEventHandler = new FeishuEventHandler();
export { FeishuEventHandler };
