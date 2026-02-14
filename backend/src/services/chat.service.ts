import { llmService } from '../llm/index.js';
import { agentService } from './agent.service.js';
import { sessionService } from './session.service.js';
import { messageService } from './message.service.js';
import { conversationService } from './conversation.service.js';
import type { ChatRequest, ChatResponse, AgentConfig } from '../models/agent.types.js';

export class ChatService {
  async chat(agentId: string, request: ChatRequest): Promise<ChatResponse> {
    console.log('[ChatService] chat called:', { agentId, request });
    
    const agent = await agentService.getById(agentId);
    if (!agent) {
      console.error('[ChatService] Agent not found:', agentId);
      throw new Error(`Agent not found: ${agentId}`);
    }

    if (!(await agentService.isAvailable(agentId))) {
      console.error('[ChatService] Agent not available:', agentId, agent.status);
      throw new Error(`Agent is not available: ${agent.status}`);
    }

    const config = agent.config as unknown as AgentConfig;
    console.log('[ChatService] Agent config:', JSON.stringify(config, null, 2));

    let session;
    if (request.sessionId) {
      session = await sessionService.getById(request.sessionId);
      if (!session || session.agentId !== agentId) {
        console.error('[ChatService] Invalid session:', request.sessionId);
        throw new Error('Invalid session');
      }
    } else {
      session = await sessionService.create({ agentId });
      console.log('[ChatService] Created session:', session.id);
    }

    await messageService.create({
      sessionId: session.id,
      role: 'user',
      content: request.message,
    });

    const messages = await this.buildMessages(session.id, config, request.message);
    console.log('[ChatService] Built messages:', messages.length, 'messages');

    console.log('[ChatService] Calling LLM provider:', config.model.provider, 'model:', config.model.modelId);
    
    try {
      const response = await llmService.chat(config.model.provider, {
        model: config.model.modelId,
        messages,
        temperature: config.model.temperature,
        maxTokens: config.model.maxTokens,
      });

      console.log('[ChatService] LLM response:', response.content?.substring(0, 100));

      const agentMessage = await messageService.create({
        sessionId: session.id,
        role: 'agent',
        content: response.content,
        metadata: {
          model: response.model,
          usage: response.usage,
        },
      });

      return {
        sessionId: session.id,
        messageId: agentMessage.id,
        content: response.content,
        reasoningContent: response.reasoningContent,
        usage: response.usage,
      };
    } catch (error) {
      console.error('[ChatService] LLM error:', error);
      throw error;
    }
  }

  async *chatStream(agentId: string, request: ChatRequest): AsyncIterable<{
    sessionId: string;
    delta: string;
    reasoningDelta?: string;
    isFinal: boolean;
    messageId?: string;
  }> {
    console.log('[ChatService] chatStream called:', { agentId, request });
    
    const agent = await agentService.getById(agentId);
    if (!agent) {
      throw new Error(`Agent not found: ${agentId}`);
    }

    if (!(await agentService.isAvailable(agentId))) {
      throw new Error(`Agent is not available: ${agent.status}`);
    }

    const config = agent.config as unknown as AgentConfig;

    let session;
    if (request.sessionId) {
      session = await sessionService.getById(request.sessionId);
      if (!session || session.agentId !== agentId) {
        throw new Error('Invalid session');
      }
    } else {
      session = await sessionService.create({ agentId });
    }

    await messageService.create({
      sessionId: session.id,
      role: 'user',
      content: request.message,
    });

    const messages = await this.buildMessages(session.id, config, request.message);

    let fullContent = '';
    let fullReasoning = '';

    try {
      for await (const chunk of llmService.chatStream(config.model.provider, {
        model: config.model.modelId,
        messages,
        temperature: config.model.temperature,
        maxTokens: config.model.maxTokens,
      })) {
        fullContent += chunk.delta;
        if (chunk.reasoningDelta) {
          fullReasoning += chunk.reasoningDelta;
        }

        yield {
          sessionId: session.id,
          delta: chunk.delta,
          reasoningDelta: chunk.reasoningDelta,
          isFinal: false,
        };

        if (chunk.isFinal) {
          const agentMessage = await messageService.create({
            sessionId: session.id,
            role: 'agent',
            content: fullContent,
            metadata: {
              reasoningContent: fullReasoning || undefined,
            },
          });

          const sessionWithConv = await sessionService.getById(session.id);
          if (sessionWithConv?.conversationId) {
            const conversation = await conversationService.getById(sessionWithConv.conversationId);
            if (conversation && !conversation.title) {
              conversationService.generateTitle(sessionWithConv.conversationId).catch(err => {
                console.error('[ChatService] Failed to generate title:', err);
              });
            }
          }

          yield {
            sessionId: session.id,
            delta: '',
            isFinal: true,
            messageId: agentMessage.id,
          };
        }
      }
    } catch (error) {
      console.error('[ChatService] Stream error:', error);
      throw error;
    }
  }

  private async buildMessages(
    sessionId: string,
    config: AgentConfig,
    currentMessage: string
  ): Promise<{ role: 'system' | 'user' | 'assistant'; content: string }[]> {
    const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [];

    if (config.systemPrompt) {
      messages.push({
        role: 'system',
        content: config.systemPrompt,
      });
    }

    if (config.memory.type !== 'none' && config.memory.maxHistory) {
      const historyLimit = Math.floor(config.memory.maxHistory / 2);
      console.log(`[ChatService] Memory config: type=${config.memory.type}, maxHistory=${config.memory.maxHistory}, historyLimit=${historyLimit}`);
      
      const history = await messageService.getRecentMessages(sessionId, historyLimit * 2);
      console.log(`[ChatService] Retrieved ${history.length} history messages`);

      for (const msg of history) {
        if (msg.role === 'user' || msg.role === 'agent') {
          messages.push({
            role: msg.role === 'agent' ? 'assistant' : msg.role,
            content: msg.content,
          });
        }
      }
    } else {
      console.log(`[ChatService] Memory disabled or no maxHistory: type=${config.memory.type}, maxHistory=${config.memory.maxHistory}`);
    }

    messages.push({
      role: 'user',
      content: currentMessage,
    });

    return messages;
  }
}

export const chatService = new ChatService();
