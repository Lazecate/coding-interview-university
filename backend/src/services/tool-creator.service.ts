/**
 * Tool Creator Agent Service
 * 工具创建代理服务 - 通过对话引导用户创建工具
 */
import { v4 as uuidv4 } from 'uuid';
import { toolRegistry } from '../executors/tool.registry.js';
import { toolService } from '../services/tool.service.js';
import { llmService } from '../llm/llm.service.js';
import { prisma } from '../config/database.js';
import type {
  ToolProperties,
  ToolCreationSession,
  DialogMessage,
  DuplicateCheckResult,
  CodeGenerationResult,
  ToolCreationResult,
  IntentAnalysis,
} from '../models/tool-creator.types.js';
import type { ToolCategory } from '../models/tool.types.js';

const SYSTEM_PROMPT = `你是一个专业的工具创建助手。你的任务是帮助用户快速创建工具。

## 工作流程

1. **分析用户需求** - 从用户描述中提取工具信息
2. **生成表单模板** - 展示收集到的信息，让用户确认或修改
3. **处理修改** - 用户修改时，更新对应字段并重新展示表单
4. **快速创建** - 用户确认后立即创建工具

## 需要收集的信息

| 字段 | 说明 | 示例 |
|------|------|------|
| name | 工具ID，小写下划线 | pdf_parser |
| displayName | 显示名称 | PDF解析器 |
| description | 功能描述 | 解析PDF文件，提取文本内容 |
| category | 类别 | compute/data/system/network/file |
| inputSchema | 输入参数(JSON Schema) | {"type":"object","properties":{...}} |
| outputSchema | 输出格式(JSON Schema) | {"type":"object","properties":{...}} |
| executionType | 执行类型 | builtin/plugin/remote |

## 处理用户修改

当用户说"把xxx改成yyy"、"修改xxx为yyy"时：
- 识别要修改的字段
- 更新该字段的值
- 返回 action="show_form" 重新展示表单

## 响应格式

你必须返回以下 JSON 格式（不要包含 markdown 代码块）：

{"action":"show_form","data":{"name":"工具id","displayName":"显示名称","description":"描述","category":"data","inputSchema":{"type":"object","properties":{...}},"outputSchema":{"type":"object","properties":{...}},"executionType":"plugin","modifiedFields":["被修改的字段列表"],"message":"友好的提示信息，说明修改了什么"}}

### action 类型：
- "show_form" - 展示表单让用户确认（首次或修改后）
- "create_tool" - 用户确认创建，直接创建工具
- "ask_clarification" - 需要用户澄清（信息严重不足时）

## 重要规则

1. 尽可能从用户描述中推断所有信息，不要反复问问题
2. 用户修改时，只更新被修改的字段，保留其他字段不变
3. 用户说"确认"、"创建"、"开始"、"没问题"等词时，返回 action="create_tool"
4. 始终返回纯 JSON，不要包含任何其他文字
5. message 字段用中文友好地说明当前状态或修改内容`;

const FORM_TEMPLATE = `
## 工具创建表单

| 字段 | 值 | 状态 |
|------|-----|------|
| **工具ID** | {name} | {nameStatus} |
| **显示名称** | {displayName} | {displayNameStatus} |
| **功能描述** | {description} | {descriptionStatus} |
| **类别** | {category} | {categoryStatus} |
| **执行类型** | {executionType} | {executionTypeStatus} |

### 输入参数
\`\`\`json
{inputSchema}
\`\`\`

### 输出格式
\`\`\`json
{outputSchema}
\`\`\`

---
**请回复 "确认创建" 或修改上述信息**
`;

export class ToolCreatorService {
  private sessions: Map<string, ToolCreationSession> = new Map();

  private async getProviderAndModel(): Promise<{ providerId: string; modelId: string; maxHistory: number }> {
    const systemConfig = await prisma.systemConfig.findUnique({
      where: { key: 'system_agent_model_system_tool_creator' },
    });

    if (systemConfig) {
      const config = systemConfig.value as { provider?: string; modelId?: string; maxHistory?: number };
      if (config.provider && config.modelId) {
        console.log(`[ToolCreator] Using saved config: provider=${config.provider}, model=${config.modelId}, maxHistory=${config.maxHistory || 50}`);
        return { 
          providerId: config.provider, 
          modelId: config.modelId,
          maxHistory: config.maxHistory || 50 
        };
      }
    }

    const provider = await prisma.lLMProvider.findFirst({
      where: { status: 'active' },
    });
    
    if (!provider) {
      throw new Error('未配置 LLM 服务提供商，请先在设置中添加 LLM 服务');
    }
    
    const models = provider.models as string[];
    const modelId = provider.defaultModel || models[0] || 'gpt-3.5-turbo';
    
    console.log(`[ToolCreator] Using default provider: provider=${provider.id}, model=${modelId}`);
    return { providerId: provider.id, modelId, maxHistory: 50 };
  }

  createSession(userId?: string): ToolCreationSession {
    const session: ToolCreationSession = {
      id: uuidv4(),
      userId,
      status: 'idle',
      collectedProps: {},
      messages: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  getSession(sessionId: string): ToolCreationSession | undefined {
    return this.sessions.get(sessionId);
  }

  async processMessage(sessionId: string, userInput: string): Promise<{
    message: string;
    session: ToolCreationSession;
    isComplete: boolean;
    duplicateCheck?: DuplicateCheckResult;
  }> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    session.messages.push({
      role: 'user',
      content: userInput,
      timestamp: new Date(),
    });
    session.status = 'collecting';
    session.updatedAt = new Date();

    const isConfirming = /^(确认|创建|开始|yes|ok|确定)/i.test(userInput.trim());
    
    if (isConfirming && Object.keys(session.collectedProps).length > 0) {
      session.status = 'creating';
      const result = await this.createToolFromSession(session);
      return {
        message: result.message,
        session,
        isComplete: true,
      };
    }

    const intentAnalysis = await this.analyzeIntent(
      userInput, 
      session.collectedProps,
      session.messages.slice(0, -1)
    );
    
    session.collectedProps = {
      ...session.collectedProps,
      ...intentAnalysis.extractedProps,
    };

    if (intentAnalysis.action === 'create_tool' || isConfirming) {
      session.status = 'creating';
      const result = await this.createToolFromSession(session);
      return {
        message: result.message,
        session,
        isComplete: true,
      };
    }

    const requiredProps: (keyof ToolProperties)[] = ['name', 'description', 'category', 'inputSchema', 'outputSchema', 'executionType'];
    const missingProps = requiredProps.filter(prop => !session.collectedProps[prop as keyof typeof session.collectedProps]);
    const isComplete = missingProps.length === 0;

    let responseMessage = intentAnalysis.message || this.formatFormMessage(session.collectedProps, missingProps);

    session.messages.push({
      role: 'assistant',
      content: responseMessage,
      timestamp: new Date(),
    });

    return {
      message: responseMessage,
      session,
      isComplete,
    };
  }

  private formatFormMessage(props: Partial<ToolProperties>, missingProps: string[]): string {
    const getStatus = (field: string) => missingProps.includes(field) ? '⚠️ 需要补充' : '✅';
    
    let form = FORM_TEMPLATE
      .replace('{name}', (props.name as string) || '-')
      .replace('{nameStatus}', getStatus('name'))
      .replace('{displayName}', (props.displayName as string) || (props.name as string) || '-')
      .replace('{displayNameStatus}', getStatus('displayName'))
      .replace('{description}', (props.description as string) || '-')
      .replace('{descriptionStatus}', getStatus('description'))
      .replace('{category}', (props.category as string) || '-')
      .replace('{categoryStatus}', getStatus('category'))
      .replace('{executionType}', (props.executionType as string) || '-')
      .replace('{executionTypeStatus}', getStatus('executionType'))
      .replace('{inputSchema}', JSON.stringify(props.inputSchema || {}, null, 2))
      .replace('{outputSchema}', JSON.stringify(props.outputSchema || {}, null, 2));
    
    return form;
  }

  private async createToolFromSession(session: ToolCreationSession): Promise<{ message: string; toolId?: string }> {
    const props = session.collectedProps as ToolProperties;
    
    try {
      const tool = await toolService.create({
        id: props.name,
        name: props.displayName || props.name,
        description: props.description,
        category: props.category as ToolCategory,
        inputSchema: props.inputSchema as any,
        outputSchema: props.outputSchema as any,
        execution: {
          type: props.executionType as 'builtin' | 'plugin' | 'remote',
          entrypoint: props.name,
          timeout: 30,
        },
      });

      session.messages.push({
        role: 'assistant',
        content: `✅ 工具创建成功！\n\n**工具ID:** ${tool.id}\n**工具名称:** ${tool.name}\n\n您可以在工具列表中查看和使用此工具。`,
        timestamp: new Date(),
      });

      return {
        message: `✅ 工具创建成功！\n\n**工具ID:** ${tool.id}\n**工具名称:** ${tool.name}\n\n您可以在工具列表中查看和使用此工具。`,
        toolId: tool.id,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '创建失败';
      return {
        message: `❌ 工具创建失败: ${errorMessage}`,
      };
    }
  }

  private async analyzeIntent(
    userInput: string,
    currentProps: Partial<ToolProperties>,
    historyMessages: DialogMessage[] = []
  ): Promise<IntentAnalysis & { action: string; message?: string }> {
    const prompt = `当前已收集的属性：
${JSON.stringify(currentProps, null, 2)}

用户输入：
${userInput}

请分析用户输入，提取工具属性。如果用户确认创建，设置 action="create_tool"。`;

    try {
      const { providerId, modelId, maxHistory } = await this.getProviderAndModel();
      console.log(`[ToolCreator] Calling LLM: provider=${providerId}, model=${modelId}`);
      console.log(`[ToolCreator] History messages: ${historyMessages.length}, maxHistory: ${maxHistory}`);
      
      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: SYSTEM_PROMPT },
      ];
      
      const historyLimit = Math.min(historyMessages.length, maxHistory);
      for (const msg of historyMessages.slice(-historyLimit)) {
        messages.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.content,
        });
      }
      
      messages.push({ role: 'user', content: prompt });
      
      console.log(`[ToolCreator] Total messages: ${messages.length}`);
      
      const response = await llmService.chat(providerId, {
        model: modelId,
        messages,
        temperature: 0.3,
      });

      console.log(`[ToolCreator] LLM response received, length=${response.content?.length || 0}`);
      const content = response.content || '';
      
      let jsonStr = content.trim();
      
      if (jsonStr.includes('```json')) {
        const match = jsonStr.match(/```json\s*([\s\S]*?)\s*```/);
        if (match) jsonStr = match[1];
      } else if (jsonStr.includes('```')) {
        const match = jsonStr.match(/```\s*([\s\S]*?)\s*```/);
        if (match) jsonStr = match[1];
      }
      
      const startIndex = jsonStr.indexOf('{');
      const endIndex = jsonStr.lastIndexOf('}');
      if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
        jsonStr = jsonStr.slice(startIndex, endIndex + 1);
      }
      
      try {
        const parsed = JSON.parse(jsonStr);
        return {
          type: 'create_tool',
          action: parsed.action || 'show_form',
          extractedProps: {
            name: parsed.data?.name,
            displayName: parsed.data?.displayName,
            description: parsed.data?.description,
            category: parsed.data?.category,
            inputSchema: parsed.data?.inputSchema,
            outputSchema: parsed.data?.outputSchema,
            executionType: parsed.data?.executionType,
          },
          confidence: parsed.data?.confidence || 0.8,
          missingProps: parsed.data?.missingFields || [],
          suggestedQuestions: [],
          message: parsed.data?.message,
        };
      } catch (parseError) {
        console.error('JSON parse error:', parseError);
        console.error('Attempted to parse:', jsonStr);
        
        return {
          type: 'create_tool',
          action: 'show_form',
          extractedProps: currentProps,
          confidence: 0.5,
          missingProps: [],
          suggestedQuestions: [],
          message: '我理解了您的需求。请确认或补充工具信息。',
        };
      }
    } catch (error) {
      console.error('Intent analysis error:', error);
      throw error;
    }
  }

  async checkDuplicate(props: Partial<ToolProperties>): Promise<DuplicateCheckResult> {
    const duplicates: DuplicateCheckResult['duplicates'] = [];

    if (props.name) {
      const existingByName = toolRegistry.getTool(props.name.toString().toLowerCase().replace(/\s+/g, '_'));
      if (existingByName) {
        duplicates.push({
          id: existingByName.id,
          name: existingByName.name,
          description: existingByName.description,
          similarity: 1.0,
          matchType: 'name',
        });
      }

      const { items: dbTools } = await toolService.list({ status: 'active' });
      for (const tool of dbTools) {
        if (tool.name.toLowerCase() === props.name.toString().toLowerCase()) {
          duplicates.push({
            id: tool.id,
            name: tool.name,
            description: tool.description || '',
            similarity: 1.0,
            matchType: 'name',
          });
        }
      }
    }

    return {
      hasDuplicate: duplicates.length > 0,
      duplicates,
    };
  }

  async createTool(sessionId: string): Promise<ToolCreationResult> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const props = session.collectedProps as ToolProperties;
    const duplicateCheck = await this.checkDuplicate(props);

    if (duplicateCheck.hasDuplicate) {
      return {
        success: false,
        error: '存在相似工具',
        duplicateCheck,
      };
    }

    try {
      const tool = await toolService.create({
        id: props.name,
        name: props.displayName || props.name,
        description: props.description,
        category: props.category as ToolCategory,
        inputSchema: props.inputSchema as any,
        outputSchema: props.outputSchema as any,
        execution: {
          type: props.executionType as 'builtin' | 'plugin' | 'remote',
          entrypoint: props.name,
          timeout: 30,
        },
      });

      return {
        success: true,
        toolId: tool.id,
        tool,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async generateCode(props: ToolProperties): Promise<CodeGenerationResult> {
    const prompt = `请为以下工具生成执行代码：

工具名称：${props.name}
功能描述：${props.description}
输入参数：${JSON.stringify(props.inputSchema, null, 2)}
输出格式：${JSON.stringify(props.outputSchema, null, 2)}
执行类型：${props.executionType}

请生成完整的 TypeScript 执行函数代码。

只返回代码，不要有其他说明。`;

    try {
      const { providerId, modelId, maxHistory: _ } = await this.getProviderAndModel();
      const response = await llmService.chat(providerId, {
        model: modelId,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
      });

      const content = response.content || '';
      const codeMatch = content.match(/```(?:typescript|ts)?\n?([\s\S]*?)```/);
      
      if (codeMatch) {
        return {
          success: true,
          code: codeMatch[1].trim(),
          testCode: await this.generateTestCode(props),
        };
      }

      return {
        success: false,
        error: 'Failed to extract code from response',
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private async generateTestCode(props: ToolProperties): Promise<string> {
    return `
// Test for ${props.name}
import { ${props.name} } from './${props.name}';

describe('${props.name}', () => {
  it('should execute successfully', async () => {
    const result = await ${props.name}({});
    expect(result).toBeDefined();
  });
});
`;
  }
}

export const toolCreatorService = new ToolCreatorService();
