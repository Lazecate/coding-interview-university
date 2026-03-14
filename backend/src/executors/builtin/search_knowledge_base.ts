/**
 * 知识库检索内置工具
 * Agent 通过 tool calling 主动查询知识库
 */

import { embed } from '../../embedding/embedding.service.js';
import { vectorStore } from '../../embedding/vector-store.js';
import { getAgentContext } from '../../connectors/feishu/context.js';

export const searchKnowledgeBaseDefinition = {
  id: 'search_knowledge_base',
  name: 'search_knowledge_base',
  description: '在知识库中检索相关信息。当用户的问题可能需要参考文档、规范或历史资料时使用。',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: '检索关键词或问题',
      },
      knowledgeBaseId: {
        type: 'string',
        description: '指定知识库 ID（可选，不指定则搜索所有可用知识库）',
      },
      topK: {
        type: 'number',
        description: '返回结果数量，默认 5',
      },
    },
    required: ['query'],
  },
};

export async function executeSearchKnowledgeBase(
  input: { query: string; knowledgeBaseId?: string; topK?: number },
): Promise<Record<string, unknown>> {
  const { query, knowledgeBaseId, topK = 5 } = input;

  // 从 agent 执行上下文获取 allowedKnowledgeBases
  const agentCtx = getAgentContext();
  const capabilities = (agentCtx?.agentConfig as Record<string, unknown>)?.capabilities as Record<string, unknown> | undefined;
  const allowedKBs = (capabilities?.allowedKnowledgeBases as string[]) || [];

  const targetKBs = knowledgeBaseId
    ? [knowledgeBaseId].filter((id) => allowedKBs.includes(id))
    : allowedKBs;

  if (targetKBs.length === 0) {
    return { results: [], message: '没有可用的知识库' };
  }

  try {
    const queryVector = await embed([query]);

    const results = await vectorStore.hybridSearch({
      embedding: queryVector[0],
      query,
      knowledgeBaseIds: targetKBs,
      sourceType: 'knowledge',
      topK,
      threshold: 0.5,
    });

    return {
      results: results.map((r) => ({
        content: r.content,
        source: (r.metadata as Record<string, unknown>)?.filename || 'unknown',
        score: r.rrfScore,
      })),
      totalFound: results.length,
    };
  } catch (error) {
    return {
      results: [],
      error: error instanceof Error ? error.message : 'Search failed',
    };
  }
}
