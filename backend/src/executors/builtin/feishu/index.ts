import type { BuiltinToolFunction } from '../../../models/tool.types.js';
import { feishuMessageBridge } from '../../../connectors/feishu/bridge.js';
import { getCurrentAgentConfig, getCurrentAgentId } from '../../../connectors/feishu/context.js';

/**
 * 飞书发送消息工具
 * 用于 Agent 调用向飞书用户发送消息
 */
export const feishuSendMessage: BuiltinToolFunction = async (input) => {
  const params = input as {
    receiver: string;
    receiverType?: 'user' | 'chat';
    content: string;
  };

  const agentId = getCurrentAgentId();
  const agentConfig = getCurrentAgentConfig();

  console.log('[FeishuTool] send-message called:', { params, agentId });

  if (!agentId) {
    return {
      success: false,
      error: '无法获取 Agent 上下文',
    };
  }

  if (!agentConfig?.feishuAppId || !agentConfig?.feishuAppSecret) {
    return {
      success: false,
      error: '飞书 Bot 未配置，请先在 Agent 设置中配置飞书应用凭证',
    };
  }

  const config = {
    appId: agentConfig.feishuAppId as string,
    appSecret: agentConfig.feishuAppSecret as string,
  };

  const receiveIdType = params.receiverType === 'chat' ? 'chat_id' : 'open_id';

  const result = await feishuMessageBridge.sendTextMessage(
    agentId,
    config,
    params.receiver,
    receiveIdType,
    params.content
  );

  return result;
};

/**
 * 飞书发送卡片消息工具
 */
export const feishuSendCard: BuiltinToolFunction = async (input) => {
  const params = input as {
    receiver: string;
    receiverType?: 'user' | 'chat';
    cardContent: Record<string, unknown>;
  };

  const agentId = getCurrentAgentId();
  const agentConfig = getCurrentAgentConfig();

  console.log('[FeishuTool] send-card called:', { params, agentId });

  if (!agentId || !agentConfig?.feishuAppId || !agentConfig?.feishuAppSecret) {
    return {
      success: false,
      error: '飞书 Bot 未配置',
    };
  }

  const config = {
    appId: agentConfig.feishuAppId as string,
    appSecret: agentConfig.feishuAppSecret as string,
  };

  const receiveIdType = params.receiverType === 'chat' ? 'chat_id' : 'open_id';

  const result = await feishuMessageBridge.sendCard(
    agentId,
    config,
    params.receiver,
    receiveIdType,
    params.cardContent
  );

  return result;
};

/**
 * 飞书创建文档工具
 */
export const feishuCreateDocument: BuiltinToolFunction = async (input) => {
  const params = input as {
    title: string;
    content: string;
  };

  console.log('[FeishuTool] create-document called with params:', {
    title: params.title,
    contentLength: params.content?.length || 0,
    contentPreview: params.content?.substring(0, 100) || 'empty',
  });

  const agentId = getCurrentAgentId();
  const agentConfig = getCurrentAgentConfig();

  console.log('[FeishuTool] Agent context:', { agentId, hasConfig: !!agentConfig });

  if (!agentId || !agentConfig?.feishuAppId || !agentConfig?.feishuAppSecret) {
    console.error('[FeishuTool] Feishu Bot not configured');
    return {
      success: false,
      error: '飞书 Bot 未配置',
    };
  }

  // 获取最新的 agent 配置（包括 workspace 设置）
  const { prisma } = await import('../../../config/database.js');
  const latestAgent = await prisma.agent.findUnique({
    where: { id: agentId },
  });

  if (!latestAgent) {
    console.error('[FeishuTool] Agent not found:', agentId);
    return {
      success: false,
      error: 'Agent 不存在',
    };
  }

  // 解析 workspace 配置
  const workspace = (latestAgent as any).feishuWorkspace || 'https://feishu.cn';
  const url = new URL(workspace);
  const domain = `${url.protocol}//${url.host}`;
  
  // 提取 folder token
  let folderToken: string | undefined;
  const pathname = url.pathname;
  const folderIndex = pathname.indexOf('/folder/');
  if (folderIndex !== -1) {
    folderToken = pathname.slice(folderIndex + '/folder/'.length).replace(/\/$/, '') || undefined;
  } else if (pathname.length > 1) {
    folderToken = pathname.slice(1).replace(/\/$/, '') || undefined;
  }

  console.log('[FeishuTool] Workspace config - domain:', domain, 'folderToken:', folderToken || 'none');

  const config = {
    appId: agentConfig.feishuAppId as string,
    appSecret: agentConfig.feishuAppSecret as string,
    domain,
    folderToken,
  };

  console.log('[FeishuTool] Calling feishuMessageBridge.createDocument...');

  const result = await feishuMessageBridge.createDocument(
    agentId,
    config,
    params.title,
    params.content
  );

  console.log('[FeishuTool] createDocument result:', {
    success: result.success,
    documentToken: result.documentToken,
    error: result.error,
  });

  if (result.success && result.documentToken) {
    const docUrl = `${domain}/docx/${result.documentToken}`;
    console.log('[FeishuTool] Document URL:', docUrl);
    return {
      success: true,
      documentUrl: docUrl,
    };
  }

  return {
    success: false,
    error: result.error || '创建文档失败',
  };
};

/**
 * 飞书读取文档工具
 */
export const feishuReadDocument: BuiltinToolFunction = async (input) => {
  const params = input as {
    documentUrlOrToken: string;
  };

  const agentId = getCurrentAgentId();
  const agentConfig = getCurrentAgentConfig();

  console.log('[FeishuTool] read-document called:', { params, agentId });

  if (!agentId || !agentConfig?.feishuAppId || !agentConfig?.feishuAppSecret) {
    return {
      success: false,
      error: '飞书 Bot 未配置',
    };
  }

  // 从URL中提取token，或直接使用token
  let documentToken = params.documentUrlOrToken;
  if (documentToken.includes('feishu.cn')) {
    const match = documentToken.match(/([a-zA-Z0-9]+)$/);
    if (match) {
      documentToken = match[1];
    }
  }

  const config = {
    appId: agentConfig.feishuAppId as string,
    appSecret: agentConfig.feishuAppSecret as string,
  };

  const result = await feishuMessageBridge.getDocumentContent(
    agentId,
    config,
    documentToken
  );

  if (result.success && result.content) {
    // 将换行符替换为空格，避免 Ollama SDK 处理 JSON 时报错
    const cleanedContent = result.content.replace(/\n/g, ' ');
    
    return {
      success: true,
      content: cleanedContent,
    };
  }

  return {
    success: false,
    error: result.error || '读取文档失败',
  };
};
