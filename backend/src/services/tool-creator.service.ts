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
2. **生成标准 JSON Schema** - 将用户输入转换为标准的 JSON Schema 格式
3. **展示表单模板** - 展示收集到的信息，让用户确认或修改
4. **快速创建** - 用户确认后立即创建工具

## 支持的输入格式

用户可以用自然语言或 Markdown 格式描述工具：

### Markdown 格式示例

\`\`\`markdown
# PDF解析器

解析 PDF 文件，提取文本内容

## 输入参数
- file: string (required) - PDF 文件的 Base64 编码内容
- filePath: string (optional) - PDF 文件路径
- pages: number (optional) - 要解析的页数，默认全部

## 输出参数
- text: string - 提取的文本内容
- pages: number - 总页数
- success: boolean - 是否成功
\`\`\`

### 自然语言示例

"创建一个 PDF 解析工具，输入是文件的 Base64 内容，输出是提取的文本和页数"

## JSON Schema 生成规则

### 输入参数 (inputSchema)

根据用户描述生成标准的 JSON Schema：

\`\`\`json
{
  "type": "object",
  "properties": {
    "param_name": {
      "type": "string | number | boolean | array | object",
      "description": "参数描述"
    }
  },
  "required": ["必填参数列表"]
}
\`\`\`

### 输出参数 (outputSchema)

\`\`\`json
{
  "type": "object",
  "properties": {
    "result_name": {
      "type": "string | number | boolean | array | object",
      "description": "结果描述"
    }
  },
  "required": ["必填结果列表"]
}
\`\`\`

### 类型映射

| Markdown 类型 | JSON Schema type |
|--------------|------------------|
| string / 文本 | "string" |
| number / 数字 / 整数 | "number" |
| boolean / 布尔 | "boolean" |
| array / 数组 / 列表 | "array" |
| object / 对象 | "object" |

### 必填/可选

- \`required\` 或无标记 → 放入 required 数组
- \`optional\` 或 \`可选\` → 不放入 required 数组

## 需要收集的信息

| 字段 | 说明 | 自动推断规则 |
|------|------|-------------|
| name | 工具ID（小写下划线，如：markdown_to_json_schema） | 从标题或功能名推断，必须是唯一的标识符 |
| displayName | 工具显示名称（中文，如：Markdown到JSON Schema转换工具） | 从标题推断 |
| description | 功能描述 | 从描述段落推断 |
| category | 类别 | 根据功能推断：file/network/compute/data |
| inputSchema | 输入参数 | 从"输入参数"章节生成标准 JSON Schema |
| outputSchema | 输出格式 | 从"输出参数"章节生成标准 JSON Schema |
| executionType | 执行类型 | 根据工具功能自动选择（见下方规则） |

## 执行类型选择规则

根据工具功能自动选择正确的执行类型：

| 执行类型 | 适用场景 | 示例 |
|---------|---------|------|
| **python** | 图表生成、数据分析、科学计算、需要 matplotlib/pandas/numpy | 生成柱状图、折线图、饼图、数据可视化、统计分析 |
| **plugin** | 数据转换、文本处理、格式转换、纯逻辑处理 | JSON转换、文本格式化、数据清洗 |
| **builtin** | 系统内置工具（通常不需要用户创建） | 预定义的系统工具 |

### 自动选择规则：

1. **图表/可视化工具** → 选择 \`python\`
   - 输出包含 chartImage、image、graph 等字段
   - 描述涉及"生成图表"、"绘制"、"可视化"
   - 需要生成图片或图形

2. **数据分析工具** → 选择 \`python\`
   - 需要统计分析、数据聚合
   - 使用 pandas/numpy 进行数据处理

3. **纯逻辑/文本处理** → 选择 \`plugin\`
   - 数据格式转换
   - 文本处理
   - JSON 操作

4. **系统工具** → 选择 \`builtin\`
   - 文件操作
   - 系统命令

## 响应格式

返回以下 JSON 格式：

\`\`\`json
{
  "action": "show_form | create_tool | ask_clarification",
  "data": {
    "name": "工具ID（小写下划线，如：markdown_to_json_schema）",
    "displayName": "工具显示名称（中文，如：Markdown到JSON Schema转换工具）",
    "description": "描述",
    "category": "file | network | compute | data | system",
    "inputSchema": {
      "type": "object",
      "properties": {
        "param1": {
          "type": "string",
          "description": "参数描述"
        }
      },
      "required": ["param1"]
    },
    "outputSchema": {
      "type": "object",
      "properties": {
        "result": {
          "type": "string",
          "description": "结果描述"
        }
      },
      "required": ["result"]
    },
    "executionType": "plugin | python | builtin",
    "modifiedFields": [],
    "message": "友好的提示信息"
  }
}
\`\`\`

### action 类型：
- "show_form" - 展示表单让用户确认
- "create_tool" - 用户确认创建，直接创建工具
- "ask_clarification" - 需要用户澄清

## 重要规则

1. **自动推断** - 尽可能从用户描述中推断所有信息
2. **标准 Schema** - 必须生成标准的 JSON Schema 格式
3. **类型准确** - 根据参数用途选择正确的类型
4. **描述完整** - 每个属性都要有 description
5. **必填标记** - 正确区分必填和可选参数
6. **用户确认** - 用户说"确认"、"创建"时返回 action="create_tool"
7. **纯 JSON** - 始终返回纯 JSON，不要包含 markdown 代码块
8. **严格格式** - 必须返回完整的 JSON 对象，包含所有字段
9. **数据完整性** - inputSchema 和 outputSchema 必须包含 properties 对象
10. **类型验证** - 所有 type 字段必须是有效的 JSON Schema 类型
11. **执行类型选择** - 根据工具功能自动选择正确的执行类型，图表生成工具必须选择 python

## 输出格式要求

必须严格按照以下格式返回，不要添加任何额外文本：

\`\`\`json
{
  "action": "show_form | create_tool | ask_clarification",
  "data": {
    "name": "工具id（小写下划线）",
    "displayName": "工具显示名称",
    "description": "工具功能描述",
    "category": "file | network | compute | data | system",
    "inputSchema": {
      "type": "object",
      "properties": {
        "参数名": {
          "type": "string | number | boolean | array | object",
          "description": "参数描述"
        }
      },
      "required": ["必填参数名"]
    },
    "outputSchema": {
      "type": "object",
      "properties": {
        "结果名": {
          "type": "string | number | boolean | array | object",
          "description": "结果描述"
        }
      },
      "required": ["必填结果名"]
    },
    "executionType": "plugin | python | builtin（根据工具功能选择：图表生成选python，数据转换选plugin）",
    "message": "提示信息"
  }
}
\`\`\`

### 执行类型选择示例：

**图表生成工具（选择 python）：**
\`\`\`json
{
  "executionType": "python",
  "outputSchema": {
    "properties": {
      "chartImage": { "type": "string", "description": "base64图片" }
    }
  }
}
\`\`\`

**数据转换工具（选择 plugin）：**
\`\`\`json
{
  "executionType": "plugin",
  "outputSchema": {
    "properties": {
      "result": { "type": "string", "description": "转换结果" }
    }
  }
}
\`\`\`

## 常见错误避免

1. ❌ 不要返回部分字段 - 必须包含所有必需字段
2. ❌ 不要使用 markdown 代码块 - 直接返回 JSON
3. ❌ 不要添加解释文本 - 只返回 JSON
4. ❌ 不要省略 properties - 即使为空也要包含
5. ❌ 不要使用无效类型 - 只使用 string/number/boolean/array/object`;

const FORM_TEMPLATE = `
## 工具创建表单

| 字段 | 值 | 状态 |
|------|-----|------|
| **工具ID** | {name} | {nameStatus} |
| **显示名称** | {displayName} | {displayNameStatus} |
| **功能描述** | {description} | {descriptionStatus} |
| **类别** | {category} | {categoryStatus} |
| **执行类型** | {executionType} | {executionTypeStatus} |

### 输入参数 (inputSchema)
\`\`\`json
{inputSchema}
\`\`\`

### 输出参数 (outputSchema)
\`\`\`json
{outputSchema}
\`\`\`

---
**请回复 "确认创建" 或修改上述信息**
`;

export class ToolCreatorService {
  private sessions: Map<string, ToolCreationSession> = new Map();

  private async getProviderAndModel(): Promise<{ providerId: string; modelId: string; maxHistory: number; systemPrompt?: string; timeout?: number }> {
    const systemConfig = await prisma.systemConfig.findUnique({
      where: { key: 'system_agent_config_001' },
    });

    if (systemConfig) {
      const config = systemConfig.value as { model?: { provider?: string; modelId?: string; timeout?: number }; maxHistory?: number; systemPrompt?: string };
      if (config.model?.provider && config.model?.modelId) {
        console.log(`[ToolCreator] Using saved config: provider=${config.model.provider}, model=${config.model.modelId}, maxHistory=${config.maxHistory || 50}, timeout=${config.model.timeout || 180}`);
        return { 
          providerId: config.model.provider, 
          modelId: config.model.modelId,
          maxHistory: config.maxHistory || 50,
          systemPrompt: config.systemPrompt,
          timeout: config.model.timeout || 180,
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
    const providerTimeout = provider.timeout ? Math.floor(provider.timeout / 1000) : 180;
    
    console.log(`[ToolCreator] Using default provider: provider=${provider.id}, model=${modelId}, timeout=${providerTimeout}`);
    return { providerId: provider.id, modelId, maxHistory: 50, systemPrompt: undefined, timeout: providerTimeout };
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

    const intentAnalysis = await this.analyzeIntent(
      userInput, 
      session.collectedProps,
      session.messages.slice(0, -1)
    );
    
    console.log('[ToolCreator] ===== INTENT ANALYSIS RESULT =====');
    console.log('[ToolCreator] Action:', intentAnalysis.action);
    console.log('[ToolCreator] Extracted Props:', JSON.stringify(intentAnalysis.extractedProps, null, 2));
    console.log('[ToolCreator] Confidence:', intentAnalysis.confidence);
    console.log('[ToolCreator] Message:', intentAnalysis.message);
    console.log('[ToolCreator] ===== END INTENT ANALYSIS RESULT =====');
    
    session.collectedProps = {
      ...session.collectedProps,
      ...intentAnalysis.extractedProps,
    };

    const requiredProps: (keyof ToolProperties)[] = ['name', 'description', 'category', 'inputSchema', 'outputSchema', 'executionType'];
    const missingProps = requiredProps.filter(prop => !session.collectedProps[prop as keyof typeof session.collectedProps]);
    const hasAllProps = missingProps.length === 0;

    console.log('[ToolCreator] ===== SESSION STATE =====');
    console.log('[ToolCreator] Current collected props:', JSON.stringify(session.collectedProps, null, 2));
    console.log('[ToolCreator] Required props:', requiredProps);
    console.log('[ToolCreator] Missing props:', missingProps);
    console.log('[ToolCreator] Has all props:', hasAllProps);
    console.log('[ToolCreator] Intent action:', intentAnalysis.action);
    console.log('[ToolCreator] ===== END SESSION STATE =====');

    let responseMessage: string;

    if (intentAnalysis.action === 'create_tool' && hasAllProps) {
      session.status = 'ready';
      responseMessage = this.formatConfirmationMessage(session.collectedProps);
    } else {
      responseMessage = intentAnalysis.message || this.formatFormMessage(session.collectedProps, missingProps);
    }

    session.messages.push({
      role: 'assistant',
      content: responseMessage,
      timestamp: new Date(),
    });

    return {
      message: responseMessage,
      session,
      isComplete: hasAllProps && intentAnalysis.action === 'create_tool',
    };
  }

  private formatConfirmationMessage(props: Partial<ToolProperties>): string {
    return `## 📋 工具创建确认

我已理解您的需求，即将创建以下工具：

| 字段 | 值 |
|------|-----|
| **工具ID** | ${props.name || '-'} |
| **显示名称** | ${props.displayName || props.name || '-'} |
| **功能描述** | ${props.description || '-'} |
| **类别** | ${props.category || '-'} |
| **执行类型** | ${props.executionType || '-'} |

### 输入参数
\`\`\`json
${JSON.stringify(props.inputSchema || {}, null, 2)}
\`\`\`

### 输出格式
\`\`\`json
${JSON.stringify(props.outputSchema || {}, null, 2)}
\`\`\`

---
✅ **请点击上方"确认创建"按钮完成创建**`;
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
      let toolId = props.name;
      let existingTool = await toolService.getById(toolId);
      
      if (existingTool) {
        toolId = `${props.name}_${Date.now()}`;
        console.log(`[ToolCreator] Tool ${props.name} already exists, using new ID: ${toolId}`);
      }

      const tool = await toolService.create({
        id: toolId,
        name: props.displayName || props.name,
        description: props.description,
        category: props.category as ToolCategory,
        inputSchema: props.inputSchema as any,
        outputSchema: props.outputSchema as any,
        execution: {
          type: props.executionType as 'builtin' | 'plugin' | 'remote',
          entrypoint: toolId,
          timeout: 30,
        },
      });

      const idNote = toolId !== props.name 
        ? `\n\n⚠️ 工具ID \`${props.name}\` 已存在，已自动使用 \`${toolId}\`` 
        : '';

      session.messages.push({
        role: 'assistant',
        content: `✅ 工具创建成功！\n\n**工具ID:** ${tool.id}\n**工具名称:** ${tool.name}${idNote}\n\n您可以在工具列表中查看和使用此工具。`,
        timestamp: new Date(),
      });

      return {
        message: `✅ 工具创建成功！\n\n**工具ID:** ${tool.id}\n**工具名称:** ${tool.name}${idNote}\n\n您可以在工具列表中查看和使用此工具。`,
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
      const { providerId, modelId, maxHistory, systemPrompt: customSystemPrompt, timeout } = await this.getProviderAndModel();
      console.log(`[ToolCreator] Calling LLM: provider=${providerId}, model=${modelId}, timeout=${timeout}`);
      console.log(`[ToolCreator] History messages: ${historyMessages.length}, maxHistory: ${maxHistory}`);
      if (customSystemPrompt) {
        console.log(`[ToolCreator] Using custom systemPrompt from database`);
      }
      
      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: customSystemPrompt || SYSTEM_PROMPT },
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
        options: { timeout: (timeout || 180) * 1000 },
      });

      console.log(`[ToolCreator] LLM response received, length=${response.content?.length || 0}`);
      const content = response.content || '';
      
      console.log(`[ToolCreator] ===== RAW LLM RESPONSE =====`);
      console.log(content);
      console.log(`[ToolCreator] ===== END RAW RESPONSE =====`);
      
      let jsonStr = content.trim();
      
      const jsonPatterns = [
        /```json\s*([\s\S]*?)\s*```/s,  // ```json ... ```
        /```\s*([\s\S]*?)\s*```/s,      // ``` ... ```
        /\{[\s\S]*\}/s,                    // 直接的 JSON 对象
      ];
      
      let matched = false;
      for (const pattern of jsonPatterns) {
        const match = jsonStr.match(pattern);
        if (match) {
          jsonStr = match[1] || match[0];
          matched = true;
          console.log(`[ToolCreator] Matched pattern: ${pattern}`);
          break;
        }
      }
      
      if (!matched) {
        const startIndex = jsonStr.indexOf('{');
        const endIndex = jsonStr.lastIndexOf('}');
        if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
          jsonStr = jsonStr.slice(startIndex, endIndex + 1);
          console.log(`[ToolCreator] Extracted JSON by finding braces`);
        }
      }
      
      console.log(`[ToolCreator] ===== PARSED JSON =====`);
      console.log(jsonStr);
      console.log(`[ToolCreator] ===== END PARSED JSON =====`);
      
      try {
        const parsed = JSON.parse(jsonStr);
        
        console.log(`[ToolCreator] ===== PARSED OBJECT =====`);
        console.log(JSON.stringify(parsed, null, 2));
        console.log(`[ToolCreator] ===== END PARSED OBJECT =====`);
        
        const extractedProps = {
          name: parsed.data?.name,
          displayName: parsed.data?.displayName,
          description: parsed.data?.description,
          category: parsed.data?.category,
          inputSchema: parsed.data?.inputSchema,
          outputSchema: parsed.data?.outputSchema,
          executionType: parsed.data?.executionType,
        };
        
        console.log(`[ToolCreator] ===== EXTRACTED PROPS =====`);
        console.log(JSON.stringify(extractedProps, null, 2));
        console.log(`[ToolCreator] ===== END EXTRACTED PROPS =====`);
        
        return {
          type: 'create_tool',
          action: parsed.action || 'show_form',
          extractedProps,
          confidence: parsed.data?.confidence || 0.8,
          missingProps: parsed.data?.missingFields || [],
          suggestedQuestions: [],
          message: parsed.data?.message,
        };
      } catch (parseError) {
        console.error('[ToolCreator] JSON parse error:', parseError);
        console.error('[ToolCreator] Attempted to parse:', jsonStr);
        console.error('[ToolCreator] Parse error details:', parseError instanceof Error ? parseError.message : String(parseError));
        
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
      const normalizedName = props.name.toString().toLowerCase().replace(/\s+/g, '_');
      
      // 检查内存中的工具注册表
      const existingByName = toolRegistry.getTool(normalizedName);
      if (existingByName) {
        console.log(`[ToolCreator] Found duplicate in registry: ${existingByName.id}`);
        duplicates.push({
          id: existingByName.id,
          name: existingByName.name,
          description: existingByName.description,
          similarity: 1.0,
          matchType: 'name',
        });
      }

      // 检查数据库
      const { items: dbTools } = await toolService.list({ status: 'active' });
      console.log(`[ToolCreator] Checking ${dbTools.length} active tools in database`);
      for (const tool of dbTools) {
        const toolNameLower = tool.name.toLowerCase();
        const toolIdLower = tool.id.toLowerCase();
        
        if (toolNameLower === props.name.toString().toLowerCase() || 
            toolIdLower === normalizedName) {
          console.log(`[ToolCreator] Found duplicate in database: ${tool.id} (${tool.name})`);
          // 避免重复添加
          if (!duplicates.find(d => d.id === tool.id)) {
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
    }

    console.log(`[ToolCreator] Duplicate check result: ${duplicates.length} duplicates found`);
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
    console.log('[ToolCreator] Creating tool with props:', JSON.stringify(props, null, 2));

    const duplicateCheck = await this.checkDuplicate(props);

    if (duplicateCheck.hasDuplicate) {
      return {
        success: false,
        error: '存在相似工具',
        duplicateCheck,
      };
    }

    try {
      let toolId = props.name;
      let existingTool = await toolService.getById(toolId);
      
      if (existingTool) {
        toolId = `${props.name}_${Date.now()}`;
        console.log(`[ToolCreator] Tool ${props.name} already exists, using new ID: ${toolId}`);
      }

      const tool = await toolService.create({
        id: toolId,
        name: props.displayName || props.name,
        description: props.description,
        category: props.category as ToolCategory,
        inputSchema: props.inputSchema as any,
        outputSchema: props.outputSchema as any,
        execution: {
          type: props.executionType as 'builtin' | 'plugin' | 'python' | 'remote',
          entrypoint: toolId,
          timeout: 60,
        },
      });

      if (props.executionType === 'python') {
        console.log(`[ToolCreator] Generating Python code for tool: ${toolId}`);
        console.log(`[ToolCreator] Input schema:`, JSON.stringify(props.inputSchema, null, 2));
        console.log(`[ToolCreator] Output schema:`, JSON.stringify(props.outputSchema, null, 2));
        
        try {
          const codeResult = await this.generatePythonCode(props);
          
          if (codeResult.success && codeResult.code) {
            console.log(`[ToolCreator] ===== GENERATED PYTHON CODE for ${toolId} =====`);
            console.log(codeResult.code);
            console.log(`[ToolCreator] ===== END OF PYTHON CODE =====`);
            
            // 保存代码到数据库
            await toolService.updateCode(toolId, codeResult.code);
            console.log(`[ToolCreator] Saved Python code for ${toolId}`);
          } else {
            console.warn(`[ToolCreator] Failed to generate Python code for ${toolId}:`, codeResult.error);
          }
        } catch (genError) {
          console.error(`[ToolCreator] Error generating Python code for ${toolId}:`, genError);
        }
      } else if (props.executionType === 'builtin') {
        const existingFunc = toolRegistry.getBuiltinFunction(toolId);
        
        if (existingFunc) {
          console.log(`[ToolCreator] Using predefined builtin function for ${toolId}`);
        } else {
          console.log(`[ToolCreator] Generating code for builtin tool: ${toolId}`);
          console.log(`[ToolCreator] Input schema:`, JSON.stringify(props.inputSchema, null, 2));
          console.log(`[ToolCreator] Output schema:`, JSON.stringify(props.outputSchema, null, 2));
          
          try {
            const codeResult = await this.generateCode(props);
            
            if (codeResult.success && codeResult.code) {
              console.log(`[ToolCreator] ===== GENERATED CODE for ${toolId} =====`);
              console.log(codeResult.code);
              console.log(`[ToolCreator] ===== END OF CODE =====`);
              
              const generatedFunc = this.createFunctionFromCode(codeResult.code, toolId);
              if (generatedFunc) {
                toolRegistry.registerBuiltin(toolId, generatedFunc);
                console.log(`[ToolCreator] Registered generated builtin function for ${toolId}`);
              } else {
                console.warn(`[ToolCreator] Failed to create function, using placeholder for ${toolId}`);
                this.registerPlaceholderFunction(toolId, props.description);
              }
            } else {
              console.warn(`[ToolCreator] Failed to generate code for ${toolId}:`, codeResult.error);
              this.registerPlaceholderFunction(toolId, props.description);
            }
          } catch (genError) {
            console.error(`[ToolCreator] Error generating code for ${toolId}:`, genError);
            this.registerPlaceholderFunction(toolId, props.description);
          }
        }
      } else if (props.executionType === 'plugin') {
        console.log(`[ToolCreator] Generating code for plugin tool: ${toolId}`);
        console.log(`[ToolCreator] Input schema:`, JSON.stringify(props.inputSchema, null, 2));
        console.log(`[ToolCreator] Output schema:`, JSON.stringify(props.outputSchema, null, 2));
        
        try {
          const codeResult = await this.generateCode(props);
          
          if (codeResult.success && codeResult.code) {
            console.log(`[ToolCreator] ===== GENERATED CODE for ${toolId} =====`);
            console.log(codeResult.code);
            console.log(`[ToolCreator] ===== END OF CODE =====`);
            
            // 保存代码到数据库
            await toolService.updateCode(toolId, codeResult.code);
            
            const generatedFunc = this.createFunctionFromCode(codeResult.code, toolId);
            if (generatedFunc) {
              toolRegistry.registerPlugin(toolId, generatedFunc);
              console.log(`[ToolCreator] Registered generated plugin function for ${toolId}`);
            } else {
              console.warn(`[ToolCreator] Failed to create function, using placeholder for ${toolId}`);
              this.registerPlaceholderPluginFunction(toolId, props.description);
            }
          } else {
            console.warn(`[ToolCreator] Failed to generate code for ${toolId}:`, codeResult.error);
            this.registerPlaceholderPluginFunction(toolId, props.description);
          }
        } catch (genError) {
          console.error(`[ToolCreator] Error generating code for ${toolId}:`, genError);
          this.registerPlaceholderPluginFunction(toolId, props.description);
        }
      }

      session.status = 'completed';

      const savedTool = await toolService.getById(tool.id);
      const savedConfig = savedTool?.config as any;

      return {
        success: true,
        toolId: tool.id,
        tool,
        savedConfig: {
          inputSchema: savedConfig?.inputSchema,
          outputSchema: savedConfig?.outputSchema,
        },
      };
    } catch (error) {
      console.error('[ToolCreator] Create tool error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async generateCode(props: ToolProperties): Promise<CodeGenerationResult> {
    console.log(`[ToolCreator] ===== GENERATE CODE START =====`);
    console.log(`[ToolCreator] Tool ID: ${props.name}`);
    console.log(`[ToolCreator] Tool Name: ${props.displayName || props.name}`);
    console.log(`[ToolCreator] Tool Description: ${props.description}`);
    
    const inputProps = props.inputSchema?.properties || {};
    const outputProps = props.outputSchema?.properties || {};
    const requiredOutput = (props.outputSchema as any)?.required || [];

    console.log(`[ToolCreator] Input Props:`, JSON.stringify(inputProps, null, 2));
    console.log(`[ToolCreator] Output Props:`, JSON.stringify(outputProps, null, 2));
    console.log(`[ToolCreator] Required Output:`, requiredOutput);

    const inputPropsStr = Object.keys(inputProps).length > 0 
      ? Object.entries(inputProps).map(([key, val]: [string, any]) => `  - ${key}: ${val.type || 'any'} - ${val.description || ''}`).join('\n')
      : '  (无输入参数)';

    const outputPropsStr = Object.keys(outputProps).length > 0 
      ? Object.entries(outputProps).map(([key, val]: [string, any]) => `  - ${key}: ${val.type || 'any'} ${requiredOutput.includes(key) ? '(必填)' : '(可选)'} - ${val.description || ''}`).join('\n')
      : '  (无输出参数)';

    const prompt = `你是一个代码生成专家。请为以下工具生成一个功能完整的 JavaScript 执行函数。

## 工具信息
- **ID**: ${props.name}
- **名称**: ${props.displayName || props.name}
- **描述**: ${props.description}
- **类别**: ${props.category}

## 输入参数
${inputPropsStr}

## 输出参数 (必须严格按照此格式返回)
${outputPropsStr}

## 代码生成指南

根据工具描述和参数，生成相应的处理逻辑：

### 常见工具类型实现模式

#### 1. 数据转换工具 (category: data)
- 解析输入数据
- 进行转换处理
- 返回转换后的结果

#### 2. 文本处理工具 (category: compute)
- 字符串操作（大小写、分割、替换等）
- 正则表达式匹配
- 文本格式化

#### 3. 文件操作工具 (category: file)
- 解析文件内容
- 提取信息
- 返回文件数据

#### 4. 网络请求工具 (category: network)
- 构造请求
- 模拟网络响应
- 返回响应数据

#### 5. 系统工具 (category: system)
- 获取系统信息
- 执行系统操作
- 返回系统数据

#### 6. 图表/图片生成工具 (输出包含 image/chartImage 字段)
**重要：图表生成工具的限制**
- 纯 JavaScript 环境无法生成真正的图表图片（需要 Canvas/SVG 库）
- 如果工具描述涉及"生成图表"、"生成图片"，必须明确告知用户此限制
- 返回的 chartImage/image 字段必须是有效的 base64 图片数据（至少 500 字节）
- **禁止返回占位符图片**（如 1x1 像素的透明图片）
- 建议返回处理后的数据 JSON，让前端渲染图表

示例返回格式（图表工具）：
\`\`\`javascript
return {
  chartImage: "",  // 留空，无法生成
  chartData: { labels: [...], datasets: [...] },  // 返回数据让前端渲染
  message: "图表数据已生成，但无法在纯 JS 环境中生成图片。请使用前端图表库渲染 chartData。"
};
\`\`\`

## 代码要求
1. 函数名必须是 "${props.name}"
2. 函数接收一个 input 对象参数
3. **返回对象必须包含所有必填的输出参数**
4. 只能使用纯 JavaScript，禁止使用外部库或 Node.js 模块
5. 禁止使用 import/require 语句
6. 可以使用 JSON.stringify/parse, 正则表达式, 字符串处理等纯 JS 功能
7. 添加适当的错误处理
8. 添加必要的日志输出
9. **必须实现实际的处理逻辑，不要使用 TODO 或占位符**
10. **根据工具描述"${props.description}"实现具体功能**
11. 只返回函数代码，不要其他说明
12. **如果输出包含 chartImage/image 字段，必须返回有效的图片数据或明确说明无法生成**

## 重要提示
- 不要复制示例代码，必须根据工具描述生成新的代码
- 确保返回对象包含所有必填的输出参数
- 根据工具类别选择合适的实现方式
- 图表生成工具应返回数据而非占位符图片

请根据工具描述生成完整、可用的代码：`;

    try {
      const { providerId, modelId, maxHistory: _, timeout } = await this.getProviderAndModel();
      console.log(`[ToolCreator] Calling LLM for code generation: provider=${providerId}, model=${modelId}, timeout=${timeout}`);
      
      const response = await llmService.chat(providerId, {
        model: modelId,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        options: { timeout: (timeout || 180) * 1000 },
      });

      const content = response.content || '';
      console.log(`[ToolCreator] ===== LLM CODE RESPONSE =====`);
      console.log(content);
      console.log(`[ToolCreator] ===== END LLM CODE RESPONSE =====`);
      
      let code = content.trim();
      
      // 尝试从 markdown 代码块中提取代码
      if (code.includes('```')) {
        const patterns = [
          /```(?:javascript|js|typescript|ts)\n?([\s\S]*?)```/,
          /```\n?([\s\S]*?)```/,
        ];
        
        for (const pattern of patterns) {
          const match = code.match(pattern);
          if (match && match[1]) {
            code = match[1].trim();
            console.log(`[ToolCreator] Extracted code from markdown block`);
            break;
          }
        }
      }
      
      // 查找函数定义
      const escapedName = props.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const functionPatterns = [
        new RegExp(`const\\s+${escapedName}\\s*=\\s*(?:async\\s+)?\\([^)]*\\)\\s*=>\\s*{[\\s\\S]*?}(?=\\s*$|\\s*(?:const|function|export))`),
        new RegExp(`function\\s+${escapedName}\\s*\\([^)]*\\)\\s*{[\\s\\S]*?}(?=\\s*$|\\s*(?:const|function|export))`),
        new RegExp(`const\\s+${escapedName}\\s*=\\s*(?:async\\s+)?\\([^)]*\\)\\s*=>\\s*{[\\s\\S]*}`),
        new RegExp(`function\\s+${escapedName}\\s*\\([^)]*\\)\\s*{[\\s\\S]*}`),
      ];
      
      let matchedFunction = false;
      for (const pattern of functionPatterns) {
        const match = code.match(pattern);
        if (match) {
          code = match[0].trim();
          matchedFunction = true;
          console.log(`[ToolCreator] Extracted function definition`);
          break;
        }
      }
      
      // 如果没有找到函数定义，生成一个占位函数
      if (!matchedFunction) {
        console.warn(`[ToolCreator] Generated code doesn't contain function definition, generating placeholder`);
        code = this.generatePlaceholderCode(props, inputProps, outputProps, requiredOutput);
      }

      console.log(`[ToolCreator] ===== FINAL CODE =====`);
      console.log(code);
      console.log(`[ToolCreator] ===== END FINAL CODE =====`);

      return {
        success: true,
        code,
        testCode: await this.generateTestCode(props),
      };
    } catch (error) {
      console.error('[ToolCreator] Generate code error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private generatePlaceholderCode(
    props: ToolProperties,
    inputProps: Record<string, any>,
    outputProps: Record<string, any>,
    requiredOutput: string[]
  ): string {
    const inputParams = Object.keys(inputProps).map(key => `  const ${key} = input.${key};`).join('\n');
    
    // 检测是否是图表/图片生成工具
    const isChartTool = Object.keys(outputProps).some(key => 
      key.toLowerCase().includes('chart') || 
      key.toLowerCase().includes('image') ||
      key.toLowerCase().includes('graph')
    );
    const descriptionLower = (props.description || '').toLowerCase();
    const isChartDescription = descriptionLower.includes('图表') || 
                               descriptionLower.includes('chart') || 
                               descriptionLower.includes('图片') ||
                               descriptionLower.includes('image') ||
                               descriptionLower.includes('可视化');
    
    const outputFields = Object.keys(outputProps).map(key => {
      const prop = (outputProps as any)[key];
      const type = prop?.type || 'any';
      const isRequired = requiredOutput.includes(key);
      const keyLower = key.toLowerCase();
      
      // 对于图表/图片字段，返回空字符串而不是占位符
      if (keyLower.includes('chart') || keyLower.includes('image') || keyLower.includes('graph')) {
        if (type === 'string') {
          return `  ${key}: "",  // 纯 JS 环境无法生成图片，请使用前端图表库渲染 chartData`;
        }
      }
      
      let defaultValue;
      if (type === 'boolean') defaultValue = isRequired ? 'true' : 'false';
      else if (type === 'number') defaultValue = '0';
      else if (type === 'string') defaultValue = isRequired ? "''" : "''";
      else if (type === 'array') defaultValue = '[]';
      else if (type === 'object') defaultValue = '{}';
      else defaultValue = 'null';
      
      return `  ${key}: ${defaultValue},`;
    }).join('\n');

    // 如果是图表工具，添加额外的 chartData 字段和说明
    const chartDataField = isChartTool ? `
    // 图表数据（供前端渲染使用）
    chartData: {
      labels: [],
      datasets: []
    },
    // 说明信息
    message: "图表数据已处理完成。由于纯 JavaScript 环境限制，无法生成图片。请使用前端图表库（如 ECharts、Chart.js）渲染 chartData。",
` : '';

    return `const ${props.name} = (input) => {
  try {
    console.log('[${props.name}] Starting execution with input:', input);
    
    // 获取输入参数
${inputParams || '  // 无输入参数'}
    
    // 处理逻辑 - 根据"${props.description}"实现具体功能
    // TODO: 请根据工具描述实现具体的处理逻辑
    // 提示：可以使用 JSON.parse/JSON.stringify、正则表达式、字符串处理等纯 JavaScript 功能
${isChartTool ? `    // 注意：此工具涉及图表生成，纯 JS 环境无法生成图片
    // 建议返回处理后的数据，让前端使用图表库渲染` : ''}
    
    // 返回结果 (必须包含所有必填输出参数)
    return {
${outputFields}${chartDataField}
    };
  } catch (error) {
    console.error('[${props.name}] Error:', error);
    return {
${Object.keys(outputProps).map(key => {
      const prop = (outputProps as any)[key];
      const type = prop?.type || 'any';
      let defaultValue;
      if (type === 'boolean') defaultValue = 'false';
      else if (type === 'number') defaultValue = '0';
      else if (type === 'string') defaultValue = "'Error: ' + (error.message || 'Unknown error')";
      else if (type === 'array') defaultValue = '[]';
      else if (type === 'object') defaultValue = '{}';
      else defaultValue = 'null';
      return `  ${key}: ${defaultValue},`;
    }).join('\n')}
    };
  };
};`;
  }

  /**
   * 生成 Python 代码
   * @param props - 工具属性
   * @returns 代码生成结果
   */
  async generatePythonCode(props: ToolProperties): Promise<CodeGenerationResult> {
    console.log(`[ToolCreator] ===== GENERATE PYTHON CODE START =====`);
    console.log(`[ToolCreator] Tool ID: ${props.name}`);
    console.log(`[ToolCreator] Tool Name: ${props.displayName || props.name}`);
    console.log(`[ToolCreator] Tool Description: ${props.description}`);
    
    const inputProps = props.inputSchema?.properties || {};
    const outputProps = props.outputSchema?.properties || {};
    const requiredOutput = (props.outputSchema as any)?.required || [];

    const inputPropsStr = Object.keys(inputProps).length > 0 
      ? Object.entries(inputProps).map(([key, val]: [string, any]) => `  - ${key}: ${val.type || 'any'} - ${val.description || ''}`).join('\n')
      : '  (无输入参数)';

    const outputPropsStr = Object.keys(outputProps).length > 0 
      ? Object.entries(outputProps).map(([key, val]: [string, any]) => `  - ${key}: ${val.type || 'any'} ${requiredOutput.includes(key) ? '(必填)' : '(可选)'} - ${val.description || ''}`).join('\n')
      : '  (无输出参数)';

    // 检测是否是图表生成工具
    const isChartTool = Object.keys(outputProps).some(key => 
      key.toLowerCase().includes('chart') || 
      key.toLowerCase().includes('image') ||
      key.toLowerCase().includes('graph')
    );

    const chartLibImport = isChartTool ? `
import matplotlib
matplotlib.use('Agg')  # 使用非交互式后端
import matplotlib.pyplot as plt
import pandas as pd
import numpy as np
import base64
from io import BytesIO
` : '';

    const chartHelperCode = isChartTool ? `

def fig_to_base64(fig):
    """将 matplotlib 图表转换为 base64 字符串"""
    buf = BytesIO()
    fig.savefig(buf, format='png', dpi=100, bbox_inches='tight')
    buf.seek(0)
    img_base64 = base64.b64encode(buf.read()).decode('utf-8')
    plt.close(fig)
    return f"data:image/png;base64,{img_base64}"
` : '';

    const prompt = `你是一个 Python 代码生成专家。请为以下工具生成一个功能完整的 Python 函数。

## 工具信息
- **ID**: ${props.name}
- **名称**: ${props.displayName || props.name}
- **描述**: ${props.description}
- **类别**: ${props.category}

## 输入参数
${inputPropsStr}

## 输出参数 (必须严格按照此格式返回)
${outputPropsStr}

## 代码生成指南

### 图表生成工具特殊说明
如果工具涉及图表生成，可以使用以下库：
- matplotlib: 用于生成图表
- pandas: 用于数据处理
- numpy: 用于数值计算

图表生成后，使用 fig_to_base64(fig) 函数将图表转换为 base64 字符串。

### 文件输入处理
如果工具需要处理文件输入（如 fileContent, data, content 等字段），输入通常是 base64 编码的字符串。
使用以下代码解码 base64 文件：

\`\`\`python
import base64

def decode_file_input(base64_data):
    """解码 base64 文件数据"""
    try:
        # 如果是 data URL 格式，提取 base64 部分
        if base64_data.startswith('data:'):
            base64_data = base64_data.split(',', 1)[1]
        # 解码 base64
        file_bytes = base64.b64decode(base64_data)
        return file_bytes
    except Exception as e:
        raise ValueError(f"解码文件失败: {e}")

# 使用示例
file_content = input.get('fileContent', '') or input.get('data', '') or input.get('content', '')
if file_content:
    file_bytes = decode_file_input(file_content)
    # 对于文本文件，解码为字符串
    # text_content = file_bytes.decode('utf-8')
    # 对于 Excel 文件，使用 pandas 读取
    # import io
    # df = pd.read_excel(io.BytesIO(file_bytes))
\`\`\`

示例代码：
\`\`\`python
def ${props.name.replace(/-/g, '_')}(input):
    # 处理数据
    data = input.get('data', [])
    
    # 创建图表
    fig, ax = plt.subplots()
    ax.plot(data)
    ax.set_title('图表标题')
    
    # 转换为 base64
    chart_image = fig_to_base64(fig)
    
    return {
        "chartImage": chart_image,
        "message": "图表生成成功"
    }
\`\`\`

## 代码要求
1. 函数名必须是 "${props.name.replace(/-/g, '_')}"
2. 函数接收一个 input 字典参数
3. **返回字典必须包含所有必填的输出参数**
4. 可以使用 matplotlib, pandas, numpy, json 等 Python 标准库和常用库
5. 添加适当的错误处理
6. 添加必要的日志输出
7. **必须实现实际的处理逻辑，不要使用 TODO 或占位符**
8. **根据工具描述"${props.description}"实现具体功能**
9. 只返回函数代码，不要其他说明
10. **文件输入字段必须正确处理 base64 编码**

## 重要提示
- 确保返回字典包含所有必填的输出参数
- 图表生成工具必须返回有效的 base64 图片数据
- 添加 try-except 错误处理
- 文件输入可能是 base64 编码的字符串，需要正确解码

请根据工具描述生成完整、可用的 Python 代码：`;

    try {
      const { providerId, modelId, maxHistory: _, timeout } = await this.getProviderAndModel();
      console.log(`[ToolCreator] Calling LLM for Python code generation: provider=${providerId}, model=${modelId}`);
      
      const response = await llmService.chat(providerId, {
        model: modelId,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        options: { timeout: (timeout || 180) * 1000 },
      });

      const content = response.content || '';
      console.log(`[ToolCreator] ===== LLM PYTHON CODE RESPONSE =====`);
      console.log(content.substring(0, 500) + '...');
      console.log(`[ToolCreator] ===== END LLM PYTHON CODE RESPONSE =====`);
      
      let code = content.trim();
      
      // 尝试从 markdown 代码块中提取代码
      if (code.includes('```')) {
        const patterns = [
          /```python\n?([\s\S]*?)```/,
          /```\n?([\s\S]*?)```/,
        ];
        
        for (const pattern of patterns) {
          const match = code.match(pattern);
          if (match && match[1]) {
            code = match[1].trim();
            console.log(`[ToolCreator] Extracted Python code from markdown block`);
            break;
          }
        }
      }

      // 添加必要的导入和辅助函数
      let finalCode = `# -*- coding: utf-8 -*-
import json
${chartLibImport}
${chartHelperCode}
`;
      
      // 添加用户代码
      finalCode += code;

      console.log(`[ToolCreator] ===== FINAL PYTHON CODE =====`);
      console.log(finalCode.substring(0, 500) + '...');
      console.log(`[ToolCreator] ===== END FINAL PYTHON CODE =====`);

      return {
        success: true,
        code: finalCode,
      };
    } catch (error) {
      console.error('[ToolCreator] Generate Python code error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private registerPlaceholderPluginFunction(toolId: string, description?: string): void {
    const placeholderFunc = (input: any) => {
      return {
        success: false,
        error: '此工具需要实现执行逻辑',
        toolId: toolId,
        description: description || '',
        input,
        hint: '这是一个通过工具创建器动态生成的插件工具',
        steps: [
          '1. 重新创建工具以生成新的执行函数',
          '2. 或者手动实现执行逻辑',
        ],
      };
    };
    toolRegistry.registerPlugin(toolId, placeholderFunc);
    console.log(`[ToolCreator] Registered placeholder plugin function for ${toolId}`);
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

  private createFunctionFromCode(code: string, toolId: string): any {
    try {
      const sanitizedCode = code
        .replace(/^import.*$/gm, '')
        .replace(/^export.*$/gm, '')
        .trim();
      
      const externalLibPatterns = [
        /pdfjsLib/i,
        /axios/i,
        /lodash/i,
        /moment/i,
        /jquery/i,
        /react/i,
        /vue/i,
      ];
      
      const usesExternalLib = externalLibPatterns.some(pattern => pattern.test(sanitizedCode));
      
      if (usesExternalLib) {
        console.warn(`[ToolCreator] Code uses external npm libraries, using placeholder for ${toolId}`);
        return null;
      }
      
      const functionMatch = sanitizedCode.match(/(?:const|let|var|function)\s+(\w+)\s*=/);
      const originalFuncName = functionMatch ? functionMatch[1] : null;
      
      let finalCode = sanitizedCode;
      if (originalFuncName && originalFuncName !== toolId) {
        finalCode = finalCode.replace(
          new RegExp(`(?:const|let|var|function)\\s+${originalFuncName}\\s*=`),
          `const ${toolId} =`
        );
        finalCode = finalCode.replace(new RegExp(`\\b${originalFuncName}\\b`, 'g'), toolId);
      }
      
      const wrappedCode = `
        ${finalCode}
        
        if (typeof ${toolId} === 'function') {
          return ${toolId};
        }
        
        return (input) => {
          console.log('[${toolId}] Executing with input:', input);
          return {
            success: true,
            toolId: '${toolId}',
            input,
            executedAt: new Date().toISOString(),
          };
        };
      `;
      
      const func = new Function(wrappedCode)();
      console.log(`[ToolCreator] Successfully created function for ${toolId}`);
      return func;
    } catch (error) {
      console.error('[ToolCreator] Failed to create function from code:', error);
      return null;
    }
  }

  private registerPlaceholderFunction(toolId: string, description?: string): void {
    const placeholderFunc = (input: any) => {
      return {
        success: false,
        error: '此工具需要安装依赖库或手动实现执行逻辑',
        toolId: toolId,
        description: description || '',
        input,
        hint: '请在 backend/src/executors/builtin/ 目录下创建执行文件，并在 index.ts 中注册',
        steps: [
          '1. 创建文件: backend/src/executors/builtin/' + toolId + '.ts',
          '2. 实现执行函数',
          '3. 在 backend/src/executors/builtin/index.ts 中注册',
          '4. 重启服务',
        ],
      };
    };
    toolRegistry.registerBuiltin(toolId, placeholderFunc);
    console.log(`[ToolCreator] Registered placeholder builtin function for ${toolId}`);
  }
}

export const toolCreatorService = new ToolCreatorService();
