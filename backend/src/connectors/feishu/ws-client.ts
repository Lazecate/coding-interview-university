import { Client, WSClient, EventDispatcher, LoggerLevel } from '@larksuiteoapi/node-sdk';
import type { FeishuBotConfig } from './types.js';
import { chatService } from '../../services/chat.service.js';
import { prisma } from '../../config/database.js';
import { feishuMessageBridge } from './bridge.js';

interface FeishuWSClient {
  appId: string;
  wsClient: WSClient;
  httpClient: Client;
  agentId: string;
}

const wsClients: Map<string, FeishuWSClient> = new Map();

export async function startFeishuWSClient(agentId: string, config: FeishuBotConfig): Promise<void> {
  const key = `${agentId}`;
  
  if (wsClients.has(key)) {
    console.log(`[FeishuWS] Client for agent ${agentId} already running`);
    return;
  }

  const baseConfig = {
    appId: config.appId,
    appSecret: config.appSecret,
    loggerLevel: LoggerLevel.debug,
  };

  const httpClient = new Client(baseConfig);
  const wsClient = new WSClient({
    ...baseConfig,
    loggerLevel: LoggerLevel.info,
  });

  const eventDispatcher = new EventDispatcher({});

  // p2p聊天时存储用户信息
  const p2pChatUsers: Map<string, string> = new Map();
  
  // 存储每个 chat 的 sessionId
  const chatSessions: Map<string, string> = new Map();
  
  // 消息去重：存储已处理的消息 ID
  const processedMessageIds: Set<string> = new Set();
  
  /**
   * 内部消息处理函数
   * 处理飞书消息的完整逻辑
   */
  async function handleMessageInternal(data: any): Promise<void> {
    try {
      const message = data.message;
      if (!message) {
        console.error('[FeishuWS] No message in event data');
        return;
      }

      const chatId = message.chat_id;
      const chatType = message.chat_type;
      const messageType = message.message_type;
      
      // 尝试多种方式获取 content
      let messageContent = '';
      if (message.content) {
        messageContent = message.content;
      } else if (data.event && data.event.message && data.event.message.content) {
        messageContent = data.event.message.content;
      } else if (data.body && data.body.content) {
        messageContent = data.body.content;
      }

      console.log(`[FeishuWS] Message details - chatId: ${chatId}, chatType: ${chatType}, messageType: ${messageType}`);
      console.log(`[FeishuWS] Raw message object:`, JSON.stringify(message).slice(0, 500));
      console.log(`[FeishuWS] Full message content: ${JSON.stringify(messageContent)}`);
      console.log(`[FeishuWS] messageContent type: ${typeof messageContent}, value: ${messageContent}`);

      if (messageType !== 'text') {
        console.log(`[FeishuWS] Processing non-text message type: ${messageType}`);
      }

      // 提取文本内容 - 支持多种消息类型
      let textContent = '';
      try {
        let contentObj: any;
        if (typeof messageContent === 'string') {
          contentObj = JSON.parse(messageContent || '{}');
        } else {
          contentObj = messageContent;
        }
        
        if (messageType === 'text') {
          textContent = contentObj.text || '';
        } else if (messageType === 'post') {
          if (contentObj.post && contentObj.content) {
            const paragraphs = contentObj.content || [];
            textContent = paragraphs.map((para: any) => {
              if (para.text) return para.text;
              if (para.text_run) return para.text_run.content || '';
              return '';
            }).join('\n');
          }
        } else if (messageType === 'interactive') {
          if (contentObj.elements) {
            textContent = contentObj.elements.map((el: any) => {
              if (el.text) return el.text.content || el.text.tag || '';
              return '';
            }).join('\n');
          }
        }
      } catch (e) {
        console.log(`[FeishuWS] Failed to parse message content:`, e);
      }
      
      console.log(`[FeishuWS] Extracted textContent: ${textContent}`);
      
      // 发送者获取 - 兼容多种结构
      let senderOpenId = message.sender?.open_id || 
                         message.sender_id?.open_id || 
                         message.sender_id?.user_id;
      
      console.log(`[FeishuWS] Initial senderOpenId: ${senderOpenId}`);
      
      // 群聊中，发送者在 mentions 中
      if (!senderOpenId && message.mentions && message.mentions.length > 0) {
        const firstMention = message.mentions[0];
        senderOpenId = firstMention.id?.open_id || firstMention.id?.user_id;
        console.log(`[FeishuWS] senderOpenId from mentions: ${senderOpenId}`);
      }

      // p2p私聊时，从已记录的p2p用户中获取
      if (!senderOpenId && chatType === 'p2p') {
        senderOpenId = p2pChatUsers.get(chatId);
        console.log(`[FeishuWS] senderOpenId from p2pChatUsers: ${senderOpenId}`);
      }

      const receiveId = chatId;
      const receiveIdType = 'chat_id';

      console.log(`[FeishuWS] receiveId: ${receiveId}, receiveIdType: ${receiveIdType}`);

      if (!receiveId) {
        console.error('[FeishuWS] No receive_id found, message:', JSON.stringify(message).slice(0, 200));
        return;
      }

      console.log(`[FeishuWS] Processing message from ${senderOpenId || 'unknown'} in chat ${chatId} (${chatType}): ${textContent}`);
      console.log(`[FeishuWS] Will reply to ${receiveId} (${receiveIdType})`);

      // 获取用户昵称（静默失败，不影响主流程）
      let userName = '用户';
      if (senderOpenId) {
        try {
          const userInfo = await httpClient.contact.user.get({
            params: { user_id_type: 'open_id' },
            path: { user_id: senderOpenId },
          } as any);
          if (userInfo.code === 0 && userInfo.data?.user) {
            userName = userInfo.data.user.name || userName;
          }
        } catch (e) {
          // 静默忽略权限错误
        }
      }

      console.log(`[FeishuWS] User name: ${userName}`);

      // 发送收到消息的确认（只发一次）
      try {
        await httpClient.im.v1.message.create({
          params: {
            receive_id_type: receiveIdType,
          },
          data: {
            receive_id: receiveId,
            msg_type: 'text',
            content: JSON.stringify({ text: '收到消息，正在处理...' }),
          },
        });
        console.log(`[FeishuWS] Sent "processing" message to ${receiveId} (${receiveIdType})`);
      } catch (e: any) {
        console.error('[FeishuWS] Failed to send processing message:', e.response?.data || e.message);
      }

      const feishuContext = `[飞书消息 | 用户: ${userName}(${senderOpenId || 'unknown'})${chatId ? ' | ' + (chatType === 'group' ? '群聊: ' : '私聊: ') + chatId : ''}] `;

      console.log(`[FeishuWS] Original textContent: ${textContent}`);
      console.log(`[FeishuWS] textContent length: ${textContent.length}`);
      
      // 自动提取并读取飞书文档链接
      let enrichedContent = textContent;
      
      const cleanText = textContent.replace(/[`*]/g, '');
      console.log(`[FeishuWS] Cleaned text: ${cleanText}`);
      
      const feishuDocRegex = /https?:\/\/[^\s]*feishu\.cn\/(docx|wiki)\/([a-zA-Z0-9]+)/g;
      const docMatches = cleanText.match(feishuDocRegex);
      console.log(`[FeishuWS] Doc matches: ${JSON.stringify(docMatches)}`);
      
      if (docMatches && docMatches.length > 0) {
        console.log(`[FeishuWS] Found ${docMatches.length} Feishu document link(s):`, docMatches);
        
        for (const docUrl of docMatches) {
          try {
            const tokenMatch = docUrl.match(/feishu\.cn\/(docx|wiki)\/([a-zA-Z0-9]+)/);
            if (!tokenMatch || !tokenMatch[2]) {
              console.log(`[FeishuWS] Could not extract token from URL: ${docUrl}`);
              continue;
            }
            
            const token = tokenMatch[2];
            console.log(`[FeishuWS] Reading document token: ${token}`);
            
            const docResult = await feishuMessageBridge.getDocumentContent(
              agentId,
              config,
              token
            );
            
            if (docResult.success && docResult.content) {
              console.log(`[FeishuWS] Document content retrieved, length: ${docResult.content.length}`);
              enrichedContent += `\n\n【飞书文档内容】:\n${docResult.content}`;
            } else {
              console.log(`[FeishuWS] Failed to read document: ${docResult.error}`);
            }
          } catch (e) {
            console.log(`[FeishuWS] Error reading document:`, e);
          }
        }
      }

      const finalMessage = feishuContext + enrichedContent;
      console.log(`[FeishuWS] Final message to chatService: ${finalMessage.substring(0, 200)}...`);

      // 检测 /new 命令，开启新对话
      if (textContent.trim() === '/new') {
        // 删除缓存的 session ID
        chatSessions.delete(chatId);
        
        // 创建新的 session 和 conversation，清空上下文窗口的消息历史
        const newSession = await chatService.chat(agentId, {
          message: '开启新对话',
        });
        
        await httpClient.im.v1.message.create({
          params: {
            receive_id_type: receiveIdType,
          },
          data: {
            receive_id: receiveId,
            msg_type: 'text',
            content: JSON.stringify({ text: '已开启新对话，之前的历史记录已清除。' }),
          },
        });
        
        // 缓存新的 session ID
        chatSessions.set(chatId, newSession.sessionId);
        
        console.log(`[FeishuWS] Started new conversation for chat ${chatId}, new session: ${newSession.sessionId}`);
        return;
      }

      // 获取当前 session（如果没有则为空，后续 chatStream 会自动创建）
      let currentSessionId = chatSessions.get(chatId);
      console.log(`[FeishuWS] Current session for chat ${chatId}: ${currentSessionId}`);

      const DOC_THRESHOLD = 500;
      let fullResponse = '';
      let notifiedDocCreation = false;
      let sentPreviewText = false;

      try {
        console.log(`[FeishuWS] Starting to collect stream response...`);
        let chunkCount = 0;
        let lastChunkTime = Date.now();
        
        for await (const chunk of chatService.chatStream(agentId, {
          message: finalMessage,
          sessionId: currentSessionId,
        })) {
          chunkCount++;
          lastChunkTime = Date.now();
          
          // 保存 sessionId 以便后续使用（只保存首次创建的）
          if (chunk.sessionId && !currentSessionId) {
            currentSessionId = chunk.sessionId;
            chatSessions.set(chatId, currentSessionId);
            console.log(`[FeishuWS] Saved session ${currentSessionId} for chat ${chatId}`);
          }
          if (chunk.delta) {
            fullResponse += chunk.delta;
            
            if (chunkCount % 10 === 0) {
              console.log(`[FeishuWS] Collected ${chunkCount} chunks, current response length: ${fullResponse.length}`);
            }

            if (!notifiedDocCreation && fullResponse.length > DOC_THRESHOLD) {
              notifiedDocCreation = true;
              
              const previewText = fullResponse.substring(0, DOC_THRESHOLD);
              await httpClient.im.v1.message.create({
                params: {
                  receive_id_type: receiveIdType,
                },
                data: {
                  receive_id: receiveId,
                  msg_type: 'text',
                  content: JSON.stringify({ text: previewText }),
                },
              });
              sentPreviewText = true;

              await httpClient.im.v1.message.create({
                params: {
                  receive_id_type: receiveIdType,
                },
                data: {
                  receive_id: receiveId,
                  msg_type: 'text',
                  content: JSON.stringify({ text: '⏳ 回复内容较长，正在生成飞书文档...' }),
                },
              });
              console.log(`[FeishuWS] Notified user about long response, continuing to collect...`);
            }
          }
          
          // 检查是否是最后一个 chunk
          if (chunk.isFinal) {
            console.log(`[FeishuWS] Received final chunk at chunk ${chunkCount}`);
          }
        }

        console.log(`[FeishuWS] Stream collection complete. Total chunks: ${chunkCount}, Full response length: ${fullResponse.length}`);
        console.log(`[FeishuWS] Full response preview (first 200 chars): ${fullResponse.substring(0, 200)}`);
        console.log(`[FeishuWS] Full response preview (last 200 chars): ${fullResponse.substring(Math.max(0, fullResponse.length - 200))}`);

        if (notifiedDocCreation) {
          console.log(`[FeishuWS] Creating Feishu document for long response...`);
          console.log(`[FeishuWS] Will write fullResponse with length: ${fullResponse.length}`);
          
          // 检查 fullResponse 是否为空
          if (!fullResponse || fullResponse.trim().length === 0) {
            console.error('[FeishuWS] ERROR: fullResponse is empty! Cannot create document with empty content.');
            return;
          }
          
          // 重新获取最新的 agent 配置（包括 workspace 设置）
          const latestAgent = await prisma.agent.findUnique({
            where: { id: agentId },
          });
          
          if (!latestAgent) {
            console.error(`[FeishuWS] Agent ${agentId} not found`);
            return;
          }
          
          // 解析最新的 workspace 配置
          const workspace = (latestAgent as any).feishuWorkspace || 'https://feishu.cn';
          const { domain: latestDomain, folderToken } = parseWorkspace(workspace);
          
          console.log(`[FeishuWS] Latest workspace config - domain: ${latestDomain}, folderToken: ${folderToken || 'none'}`);
          
          // 使用最新配置创建文档
          const latestConfig = {
            ...config,
            domain: latestDomain,
            folderToken,
          };
          
          // 从内容中提取标题（取第一行或前50个字符）
          let docTitle = 'Agent 回复';
          const firstLine = fullResponse.split('\n')[0]?.trim();
          console.log(`[FeishuWS] Extracted first line for title: "${firstLine}" (length: ${firstLine?.length || 0})`);
          
          if (firstLine && firstLine.length > 0) {
            docTitle = firstLine.length > 50 ? firstLine.substring(0, 50) + '...' : firstLine;
          }
          
          console.log(`[FeishuWS] Generated document title: "${docTitle}"`);
          
          const docResult = await feishuMessageBridge.createDocument(
            agentId,
            latestConfig,
            docTitle,
            fullResponse
          );

          console.log(`[FeishuWS] Document creation result:`, {
            success: docResult.success,
            documentToken: docResult.documentToken,
            error: docResult.error
          });

          if (docResult.success && docResult.documentToken) {
            const domain = latestDomain || 'https://feishu.cn';
            // 确保 domain 不以 / 结尾，避免重复的 /
            const cleanDomain = domain.endsWith('/') ? domain.slice(0, -1) : domain;
            const docUrl = `${cleanDomain}/docx/${docResult.documentToken}`;
            const introMessage = `📄 完整回复已生成飞书文档：\n${docUrl}`;
            
            console.log(`[FeishuWS] Sending document link: ${docUrl}`);
            
            await httpClient.im.v1.message.create({
              params: {
                receive_id_type: receiveIdType,
              },
              data: {
                receive_id: receiveId,
                msg_type: 'text',
                content: JSON.stringify({ text: introMessage }),
              },
            });
            console.log(`[FeishuWS] Sent document link to ${receiveId}`);
          } else {
            console.error('[FeishuWS] Failed to create document:', docResult.error);
            const remainingText = fullResponse.substring(DOC_THRESHOLD);
            if (remainingText.length > 0) {
              await httpClient.im.v1.message.create({
                params: {
                  receive_id_type: receiveIdType,
                },
                data: {
                  receive_id: receiveId,
                  msg_type: 'text',
                  content: JSON.stringify({ text: remainingText }),
                },
              });
            }
          }
        } else {
          await httpClient.im.v1.message.create({
            params: {
              receive_id_type: receiveIdType,
            },
            data: {
              receive_id: receiveId,
              msg_type: 'text',
              content: JSON.stringify({ text: fullResponse }),
            },
          });
          console.log(`[FeishuWS] Sent response to ${receiveId}`);
        }
      } catch (e: any) {
        console.error('[FeishuWS] Error during streaming:', e.response?.data || e.message);
        if (fullResponse.length > 0 && !sentPreviewText) {
          try {
            await httpClient.im.v1.message.create({
              params: {
                receive_id_type: receiveIdType,
              },
              data: {
                receive_id: receiveId,
                msg_type: 'text',
                content: JSON.stringify({ text: fullResponse }),
              },
            });
          } catch (sendError) {
            console.error('[FeishuWS] Failed to send response:', sendError);
          }
        }
      }
    } catch (error) {
      console.error('[FeishuWS] Error handling message:', error);
    }
  }
  
  // 用户进入与机器人的私聊时记录用户
  eventDispatcher.register({
    'im.chat.access_event.bot_p2p_chat_entered_v1': async (data: any) => {
      console.log('[FeishuWS] Bot entered p2p chat:', JSON.stringify(data));
      const chatId = data.chat_id;
      const userId = data.operator_id?.user_id;
      if (chatId && userId) {
        p2pChatUsers.set(chatId, userId);
        console.log(`[FeishuWS] Recorded p2p user: ${userId} for chat ${chatId}`);
      }
    },
  });

  // 注册消息接收事件处理器
  eventDispatcher.register({
    'im.message.receive_v1': (data: any) => {
      console.log('[FeishuWS] Received message event:', JSON.stringify(data).slice(0, 800));
      
      // 消息去重：检查是否已处理过该消息
      const messageId = data.message?.message_id || data.message_id || data.uuid;
      if (messageId && processedMessageIds.has(messageId)) {
        console.log(`[FeishuWS] Duplicate message detected, skipping: ${messageId}`);
        return;
      }
      
      if (messageId) {
        processedMessageIds.add(messageId);
        // 定期清理旧的消息 ID（保留最近 1000 条）
        if (processedMessageIds.size > 1000) {
          const ids = Array.from(processedMessageIds);
          processedMessageIds.clear();
          ids.slice(-500).forEach(id => processedMessageIds.add(id));
        }
      }
      
      // 立即异步处理消息，不等待处理完成
      // 这样可以确保飞书在3秒内收到响应，避免重复推送
      // 使用 Promise.resolve().then() 确保事件处理器立即返回
      Promise.resolve().then(async () => {
        try {
          await handleMessageInternal(data);
        } catch (error) {
          console.error('[FeishuWS] Error in async message handling:', error);
        }
      }).catch(error => {
        console.error('[FeishuWS] Error in promise handling:', error);
      });
    },
  });

  try {
    await wsClient.start({
      eventDispatcher,
    });
    
    wsClients.set(key, {
      appId: config.appId,
      wsClient,
      httpClient,
      agentId,
    });
    
    console.log(`[FeishuWS] Started WebSocket client for agent ${agentId} with app ${config.appId}`);
  } catch (error) {
    console.error(`[FeishuWS] Failed to start WebSocket client for agent ${agentId}:`, error);
    throw error;
  }
}

export async function stopFeishuWSClient(agentId: string): Promise<void> {
  const key = `${agentId}`;
  const client = wsClients.get(key);
  
  if (client) {
    client.wsClient.close({ force: true });
    wsClients.delete(key);
    console.log(`[FeishuWS] Stopped WebSocket client for agent ${agentId}`);
  }
}

export async function restartFeishuWSClient(agentId: string): Promise<void> {
  await stopFeishuWSClient(agentId);
  
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
  }) as any;
  
  if (!agent || !agent.feishuBotEnabled || !agent.feishuAppId || !agent.feishuAppSecret) {
    console.log(`[FeishuWS] Agent ${agentId} not configured for Feishu, skipping restart`);
    return;
  }
  
  // 解析 workspace 配置：格式为 "https://domain.cn" 或 "https://domain.cn/folderToken"
  const workspace = (agent as any).feishuWorkspace || 'https://feishu.cn';
  const { domain, folderToken } = parseWorkspace(workspace);
  
  await startFeishuWSClient(agentId, {
    appId: agent.feishuAppId,
    appSecret: agent.feishuAppSecret,
    domain,
    folderToken,
  });
}

/**
 * 解析 workspace 配置
 * 支持格式：
 * - "https://domain.cn" - 仅域名
 * - "https://domain.cn/folderToken" - 域名 + folder token
 * - "https://domain.cn/drive/folder/folderToken" - 完整文件夹 URL
 */
function parseWorkspace(workspace: string): { domain: string; folderToken?: string } {
  try {
    const url = new URL(workspace);
    const domain = `${url.protocol}//${url.host}`;
    
    // 提取 folder token
    let folderToken: string | undefined;
    const pathname = url.pathname;
    
    // 检查是否包含 /folder/ 路径
    const folderIndex = pathname.indexOf('/folder/');
    if (folderIndex !== -1) {
      // 提取 /folder/ 之后的部分
      folderToken = pathname.slice(folderIndex + '/folder/'.length);
      // 移除可能的尾部斜杠
      folderToken = folderToken.replace(/\/$/, '') || undefined;
    } else if (pathname.length > 1) {
      // 如果没有 /folder/，但路径不为空，则整个路径作为 token（去掉开头的 /）
      folderToken = pathname.slice(1).replace(/\/$/, '') || undefined;
    }
    
    console.log(`[FeishuWS] Parsed workspace: domain=${domain}, folderToken=${folderToken || 'none'}`);
    
    return { domain, folderToken };
  } catch (error) {
    console.warn(`[FeishuWS] Invalid workspace format: ${workspace}, using default`);
    return { domain: 'https://feishu.cn' };
  }
}

export function getFeishuWSClient(agentId: string): WSClient | undefined {
  return wsClients.get(`${agentId}`)?.wsClient;
}

export async function startAllFeishuWSClients(): Promise<void> {
  const agents = await prisma.agent.findMany({
    where: {
      feishuBotEnabled: true,
      feishuAppId: { not: null },
      feishuAppSecret: { not: null },
    },
  });

  console.log(`[FeishuWS] Starting ${agents.length} Feishu WS clients...`);

  for (const agent of agents) {
    if (agent.feishuAppId && agent.feishuAppSecret) {
      try {
        const agentWithWorkspace = agent as any;
        const workspace = agentWithWorkspace.feishuWorkspace || 'https://feishu.cn';
        const { domain, folderToken } = parseWorkspace(workspace);
        
        await startFeishuWSClient(agent.id, {
          appId: agent.feishuAppId,
          appSecret: agent.feishuAppSecret,
          domain,
          folderToken,
        });
      } catch (error) {
        console.error(`[FeishuWS] Failed to start client for agent ${agent.id}:`, error);
      }
    }
  }

  console.log(`[FeishuWS] Started ${wsClients.size} Feishu WS clients`);
}
