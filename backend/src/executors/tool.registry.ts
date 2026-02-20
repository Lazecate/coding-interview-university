import type { ToolDefinition, BuiltinToolFunction } from '../models/tool.types.js';
import { toolService } from '../services/tool.service.js';

export class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();
  private builtinFunctions: Map<string, BuiltinToolFunction> = new Map();
  private pluginFunctions: Map<string, BuiltinToolFunction> = new Map();

  register(definition: ToolDefinition): void {
    this.tools.set(definition.id, definition);
  }

  registerBuiltin(id: string, func: BuiltinToolFunction): void {
    this.builtinFunctions.set(id, func);
  }

  registerPlugin(id: string, func: BuiltinToolFunction): void {
    this.pluginFunctions.set(id, func);
  }

  unregister(id: string): boolean {
    return this.tools.delete(id);
  }

  unregisterBuiltin(id: string): boolean {
    return this.builtinFunctions.delete(id);
  }

  unregisterPlugin(id: string): boolean {
    return this.pluginFunctions.delete(id);
  }

  getTool(id: string): ToolDefinition | undefined {
    return this.tools.get(id);
  }

  getBuiltinFunction(id: string): BuiltinToolFunction | undefined {
    return this.builtinFunctions.get(id);
  }

  getPluginFunction(id: string): BuiltinToolFunction | undefined {
    return this.pluginFunctions.get(id);
  }

  hasTool(id: string): boolean {
    return this.tools.has(id);
  }

  hasBuiltinFunction(id: string): boolean {
    return this.builtinFunctions.has(id);
  }

  hasPluginFunction(id: string): boolean {
    return this.pluginFunctions.has(id);
  }

  async loadTool(id: string): Promise<ToolDefinition | null> {
    if (this.tools.has(id)) {
      return this.tools.get(id)!;
    }

    const definition = await toolService.getDefinition(id);
    if (definition && definition.execution.type === 'builtin') {
      this.tools.set(id, definition);
    }
    return definition;
  }

  async loadAllActive(): Promise<void> {
    const { items } = await toolService.list({ status: 'active' });
    for (const tool of items) {
      const config = tool.config as any;
      const executionType = config.execution?.type;
      
      // Python 类型的工具不需要加载到 registry
      // 它们通过 PythonExecutor 直接从数据库获取代码执行
      if (executionType === 'python') {
        console.log(`[ToolRegistry] Skipping python tool ${tool.id} (executed by PythonExecutor)`);
        continue;
      }
      
      const definition: ToolDefinition = {
        id: tool.id,
        name: tool.name,
        version: tool.version,
        description: tool.description || '',
        category: tool.category as any,
        tags: config.tags || [],
        inputSchema: config.inputSchema,
        outputSchema: config.outputSchema,
        execution: config.execution,
        permissions: config.permissions,
        fileInput: config.fileInput,
      };
      this.tools.set(tool.id, definition);
      
      // 对于 builtin 类型的工具，检查是否已有执行函数
      if (executionType === 'builtin' && !this.builtinFunctions.has(tool.id)) {
        console.log(`[ToolRegistry] Builtin tool ${tool.id} has no registered function, using placeholder`);
        this.registerPlaceholderFunction(tool.id, tool.description);
      }
      
      // 对于 plugin 类型的工具，从数据库加载代码并注册
      if (executionType === 'plugin' && !this.pluginFunctions.has(tool.id)) {
        const code = tool.code;
        if (code) {
          console.log(`[ToolRegistry] Loading plugin code for ${tool.id} from database`);
          const func = this.createFunctionFromCode(code, tool.id);
          if (func) {
            this.pluginFunctions.set(tool.id, func);
            console.log(`[ToolRegistry] Registered plugin function for ${tool.id}`);
          } else {
            console.warn(`[ToolRegistry] Failed to create function from code for ${tool.id}, using placeholder`);
            this.registerPlaceholderPluginFunction(tool.id, tool.description);
          }
        } else {
          console.log(`[ToolRegistry] Plugin tool ${tool.id} has no code in database, using placeholder`);
          this.registerPlaceholderPluginFunction(tool.id, tool.description);
        }
      }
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
    this.builtinFunctions.set(toolId, placeholderFunc);
    console.log(`[ToolRegistry] Registered placeholder builtin function for ${toolId}`);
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
    this.pluginFunctions.set(toolId, placeholderFunc);
    console.log(`[ToolRegistry] Registered placeholder plugin function for ${toolId}`);
  }

  /**
   * 从代码创建函数
   */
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
        console.warn(`[ToolRegistry] Code uses external npm libraries, using placeholder for ${toolId}`);
        return null;
      }
      
      const functionMatch = sanitizedCode.match(/(?:const|let|var)\s+(\w+)\s*=|function\s+(\w+)\s*\(/);
      const originalFuncName = functionMatch ? (functionMatch[1] || functionMatch[2]) : null;
      
      let finalCode = sanitizedCode;
      if (originalFuncName && originalFuncName !== toolId) {
        finalCode = finalCode.replace(
          new RegExp(`(?:const|let|var)\\s+${originalFuncName}\\s*=`),
          `const ${toolId} =`
        );
        finalCode = finalCode.replace(
          new RegExp(`function\\s+${originalFuncName}\\s*\\(`),
          `function ${toolId}(`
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
      console.log(`[ToolRegistry] Successfully created function for ${toolId}`);
      return func;
    } catch (error) {
      console.error('[ToolRegistry] Failed to create function from code:', error);
      return null;
    }
  }

  getAllToolIds(): string[] {
    return Array.from(this.tools.keys());
  }

  getAllBuiltinIds(): string[] {
    return Array.from(this.builtinFunctions.keys());
  }

  clear(): void {
    this.tools.clear();
    this.builtinFunctions.clear();
    this.pluginFunctions.clear();
  }
}

export const toolRegistry = new ToolRegistry();
