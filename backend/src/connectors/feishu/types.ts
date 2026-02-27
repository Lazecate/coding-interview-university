export interface FeishuBotConfig {
  appId: string;
  appSecret: string;
  verificationToken?: string;
  encryptKey?: string;
  domain?: string;
  folderToken?: string;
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
