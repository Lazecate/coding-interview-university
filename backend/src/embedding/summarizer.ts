/**
 * 对话摘要生成器
 * 将多轮对话压缩为简短摘要，用于 Agent 长期记忆
 */

import { llmService } from '../llm/index.js';
import { prisma } from '../config/database.js';

interface MessageForSummary {
  role: string;
  content: string;
}

/**
 * 将对话消息列表压缩为摘要
 */
export async function summarizeConversation(
  messages: MessageForSummary[],
  _agentId?: string,
): Promise<string> {
  // 获取默认 LLM provider
  const defaultProvider = await prisma.lLMProvider.findFirst({
    where: { isDefault: true, status: 'active' },
  });

  if (!defaultProvider) {
    throw new Error('No default LLM provider configured for summarization');
  }

  const conversationText = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant' || m.role === 'agent')
    .map((m) => `${m.role === 'agent' ? 'assistant' : m.role}: ${m.content}`)
    .join('\n');

  const models = Array.isArray(defaultProvider.models) ? defaultProvider.models as string[] : [];
  const response = await llmService.chat(defaultProvider.id, {
    model: defaultProvider.defaultModel || models[0] || '',
    messages: [
      {
        role: 'system',
        content: '你是一个对话摘要助手。请将以下对话压缩为 2-3 句话的简短摘要，保留关键信息（主题、结论、重要数据）。只输出摘要内容，不要加标题或解释。',
      },
      {
        role: 'user',
        content: conversationText,
      },
    ],
    temperature: 0.3,
    maxTokens: 200,
  });

  return response.content;
}
