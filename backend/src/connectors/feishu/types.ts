export interface FeishuBotConfig {
  appId: string;
  appSecret: string;
  verificationToken?: string;
  encryptKey?: string;
  domain?: string;
  folderToken?: string;
  mention?: FeishuMentionConfig;
}

/**
 * 飞书 Mention 配置
 * 用于关键词触发时自动 @ 指定用户或通知指定机器人
 */
export interface FeishuMentionConfig {
  /** 是否启用 Mention 功能 */
  enabled: boolean;
  /** 触发关键词列表，如 ["@@跟进", "@@提醒"] */
  keywords: string[];
  /** 需要 @ 的用户 Open ID 列表（人类用户，格式：ou_xxx） */
  userOpenIds?: string[];
  /** 需要通知的机器人 App ID 列表（机器人，格式：cli_xxx），将直接调用 API 发送消息 */
  notifyBotIds?: string[];
}

export interface FeishuAgentConfig {
  agentId: string;
  appId: string;
  appSecret: string;
}

export interface FeishuMessageEvent {
  message_id: string;
  type?: string;
  sender: {
    open_id?: string;
    user_id?: string;
    union_id?: string;
  };
  message_type: string;
  body: {
    content: string;
  };
  chat_id?: string;
  chat_type?: string;
}

export interface FeishuEventCallback {
  type: string;
  event: FeishuMessageEvent;
  challenge?: string;
}

export interface FeishuSendMessageRequest {
  receive_id: string;
  receive_id_type: 'open_id' | 'user_id' | 'union_id' | 'chat_id';
  msg_type: 'text' | 'post' | 'image' | 'file' | 'interactive';
  content: string;
}

export interface FeishuSendMessageResponse {
  code: number;
  msg: string;
  data?: {
    message_id: string;
  };
}

export interface FeishuCardContent {
  elements: Array<{
    tag: string;
    text?: string;
    content?: string;
    actions?: Array<{
      tag: string;
      text: string;
      type: string;
      url?: string;
      value?: Record<string, unknown>;
    }>;
  }>;
}

export interface FeishuDocumentRequest {
  node_type: number;
  node_name: string;
  parent_node_token?: string;
  content?: string;
}

export interface FeishuDocumentResponse {
  code: number;
  msg: string;
  data?: {
    token: string;
    obj_token: string;
  };
}

export interface FeishuUserInfo {
  open_id?: string;
  user_id?: string;
  union_id?: string;
  name?: string;
  avatar_url?: string;
}

export type FeishuMessageType = 'text' | 'post' | 'image' | 'file' | 'interactive';

export type FeishuReceiverType = 'user' | 'chat';

export interface FeishuSessionContext {
  openId: string;
  chatId?: string;
  userName?: string;
  agentId: string;
  sessionId: string;
}
