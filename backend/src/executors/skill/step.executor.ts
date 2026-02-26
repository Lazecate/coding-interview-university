import type { Step, StepResult, ExecutionContext, Branch, BranchCondition, ProgressCallback, ExecutionEvent } from '../../models/skill.types.js';
import { toolExecutor } from '../tool.executor.js';
import { llmService } from '../../llm/index.js';

/**
 * Step 执行器
 */
export class StepExecutor {
  private onProgress?: ProgressCallback;

  /**
   * 执行 Step
   */
  async execute(step: Step, context: ExecutionContext, onProgress?: ProgressCallback): Promise<StepResult> {
    const startTime = Date.now();
    this.onProgress = onProgress;
    
    console.log(`[StepExecutor] Executing step: ${step.name} (${step.type})`);

    this.emitProgress({
      type: 'step_start',
      timestamp: Date.now(),
      data: {
        stepId: step.id,
        stepName: step.name,
        stepType: step.type,
        status: 'running',
      },
    });

    let output: Record<string, unknown> | string = {};

    try {
      switch (step.type) {
        case 'tool_call':
          output = await this.executeToolCall(step, context);
          break;
        case 'llm_call':
          output = await this.executeLlmCall(step, context);
          break;
        case 'transform':
          output = await this.executeTransform(step, context);
          break;
        case 'condition':
          output = await this.executeCondition(step, context);
          break;
        default:
          throw new Error(`Unknown step type: ${step.type}`);
      }

      if (step.outputVariable) {
        context.variables[step.outputVariable] = output;
        const outputStr = typeof output === 'string' ? output : JSON.stringify(output);
        console.log(`[StepExecutor] Set variable ${step.outputVariable} =`, outputStr.substring(0, 100));
      }

      if (step.outputField) {
        context.outputFields[step.outputField] = output;
        console.log(`[StepExecutor] Set output field ${step.outputField} =`, typeof output === 'string' ? output.substring(0, 100) : JSON.stringify(output).substring(0, 100));
      }

      this.emitProgress({
        type: 'step_complete',
        timestamp: Date.now(),
        data: {
          stepId: step.id,
          stepName: step.name,
          stepType: step.type,
          status: 'completed',
          duration: Date.now() - startTime,
          output,
        },
      });

      return {
        stepId: step.id,
        stepName: step.name,
        status: 'completed',
        output,
        duration: Date.now() - startTime,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[StepExecutor] Step ${step.name} failed:`, message);

      this.emitProgress({
        type: 'step_complete',
        timestamp: Date.now(),
        data: {
          stepId: step.id,
          stepName: step.name,
          stepType: step.type,
          status: 'failed',
          duration: Date.now() - startTime,
          error: message,
        },
      });

      if (step.onError === 'continue') {
        return {
          stepId: step.id,
          stepName: step.name,
          status: 'failed',
          error: message,
          duration: Date.now() - startTime,
        };
      }

      return {
        stepId: step.id,
        stepName: step.name,
        status: 'failed',
        error: message,
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * 发送进度事件
   */
  private emitProgress(event: ExecutionEvent): void {
    if (this.onProgress) {
      try {
        this.onProgress(event);
      } catch (error) {
        console.error('[StepExecutor] Progress callback error:', error);
      }
    }
  }

  /**
   * 执行步骤列表
   */
  async executeSteps(steps: Step[], context: ExecutionContext): Promise<StepResult[]> {
    const results: StepResult[] = [];
    for (const step of steps) {
      const result = await this.execute(step, context, this.onProgress);
      results.push(result);
      if (result.status === 'failed' && step.onError !== 'continue') {
        break;
      }
    }
    return results;
  }

  /**
   * 评估分支条件
   */
  private evaluateCondition(condition: BranchCondition, context: ExecutionContext): boolean {
    const variableValue = this.resolveVariables(`\${variables.${condition.variable}}`, context);
    
    let actualValue: string;
    if (typeof variableValue === 'string') {
      actualValue = variableValue;
    } else if (typeof variableValue === 'object' && variableValue !== null) {
      if ('content' in variableValue && typeof (variableValue as any).content === 'string') {
        actualValue = (variableValue as any).content;
      } else {
        actualValue = JSON.stringify(variableValue);
      }
    } else {
      actualValue = String(variableValue);
    }
    
    const compareValue = Array.isArray(condition.value) ? condition.value : [condition.value];

    console.log(`[StepExecutor] Evaluating condition: ${condition.variable} (${actualValue}) ${condition.operator} ${compareValue}`);

    switch (condition.operator) {
      case 'eq':
        return actualValue === compareValue[0];
      case 'ne':
        return actualValue !== compareValue[0];
      case 'gt':
        return parseFloat(actualValue) > parseFloat(compareValue[0]);
      case 'lt':
        return parseFloat(actualValue) < parseFloat(compareValue[0]);
      case 'gte':
        return parseFloat(actualValue) >= parseFloat(compareValue[0]);
      case 'lte':
        return parseFloat(actualValue) <= parseFloat(compareValue[0]);
      case 'contains':
        return actualValue.includes(compareValue[0]);
      case 'matches':
        try {
          const regex = new RegExp(compareValue[0]);
          return regex.test(actualValue);
        } catch {
          return false;
        }
      case 'in':
        return compareValue.includes(actualValue);
      default:
        return false;
    }
  }

  /**
   * 执行 tool_call
   */
  private async executeToolCall(step: Step, context: ExecutionContext): Promise<Record<string, unknown>> {
    if (!step.toolId) {
      throw new Error('toolId is required for tool_call');
    }

    const parameters = this.resolveVariables(step.parameters || {}, context) as Record<string, unknown>;

    const result = await toolExecutor.execute({
      toolId: step.toolId,
      input: parameters,
      agentId: context.agentId,
      sessionId: context.sessionId,
    });

    if (!result.success) {
      throw new Error(result.error || 'Tool execution failed');
    }

    return result.output || {};
  }

  /**
   * 执行 llm_call
   */
  private async executeLlmCall(step: Step, context: ExecutionContext): Promise<Record<string, unknown> | string> {
    if (!step.prompt) {
      throw new Error('prompt is required for llm_call');
    }

    const resolvedPrompt = this.resolveVariables(step.prompt, context) as string;
    console.log(`[StepExecutor] LLM call prompt:`, resolvedPrompt.substring(0, 200));

    const agentId = context.agentId;
    if (!agentId) {
      throw new Error('agentId is required for llm_call');
    }

    const { agentService } = await import('../../services/agent.service.js');
    const agent = await agentService.getById(agentId);
    if (!agent) {
      throw new Error(`Agent not found: ${agentId}`);
    }

    const config = agent.config as any;
    const provider = config?.model?.provider;
    const modelId = config?.model?.modelId;

    if (!provider || !modelId) {
      throw new Error('Agent model configuration is missing');
    }

    const response = await llmService.chat(provider, {
      model: modelId,
      messages: [{ role: 'user', content: resolvedPrompt }],
      temperature: step.modelConfig?.temperature ?? config?.model?.temperature,
      maxTokens: step.modelConfig?.maxTokens ?? config?.model?.maxTokens,
    });

    console.log(`[StepExecutor] LLM response:`, response.content?.substring(0, 100));

    const content = response.content || '';
    
    return this.tryParseJsonResponse(content);
  }

  /**
   * 尝试解析 JSON 响应
   * 如果响应内容是有效的 JSON，返回解析后的对象；否则返回原始字符串
   */
  private tryParseJsonResponse(content: string): Record<string, unknown> | string {
    const trimmed = content.trim();
    
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return content;
      }
    }
    
    const jsonMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[1].trim());
      } catch {
      }
    }
    
    return content;
  }

  /**
   * 执行 condition（支持分支结构，向后兼容旧格式）
   */
  private async executeCondition(step: Step, context: ExecutionContext): Promise<Record<string, unknown>> {
    if (step.branches && step.branches.length > 0) {
      return this.executeConditionNew(step, context);
    }
    
    if (step.condition) {
      return this.executeConditionLegacy(step, context);
    }
    
    throw new Error('condition step requires either "branches" or "condition" field');
  }

  /**
   * 执行新格式 condition（分支结构）
   */
  private async executeConditionNew(step: Step, context: ExecutionContext): Promise<Record<string, unknown>> {
    console.log(`[StepExecutor] Evaluating ${step.branches!.length} branches`);

    let matchedBranch: Branch | null = null;

    for (const branch of step.branches!) {
      const conditionMet = this.evaluateCondition(branch.condition, context);
      console.log(`[StepExecutor] Branch "${branch.name}": ${conditionMet}`);
      
      if (conditionMet) {
        matchedBranch = branch;
        break;
      }
    }

    const result: Record<string, unknown> = {};

    if (matchedBranch) {
      this.emitProgress({
        type: 'branch_selected',
        timestamp: Date.now(),
        data: {
          stepId: step.id,
          stepName: step.name,
          branchId: matchedBranch.id,
          branchName: matchedBranch.name,
        },
      });

      if (matchedBranch.steps.length > 0) {
        console.log(`[StepExecutor] Executing branch "${matchedBranch.name}" with ${matchedBranch.steps.length} steps`);
        const branchResults = await this.executeSteps(matchedBranch.steps, context);
        
        const lastStep = branchResults[branchResults.length - 1];
        if (lastStep && lastStep.output) {
          if (typeof lastStep.output === 'string') {
            result.content = lastStep.output;
          } else if (typeof lastStep.output === 'object' && 'content' in lastStep.output) {
            result.content = lastStep.output.content;
          } else {
            Object.assign(result, lastStep.output);
          }
        }
      }
      
      result.matchedBranch = matchedBranch.name;
    } else if (step.defaultSteps && step.defaultSteps.length > 0) {
      this.emitProgress({
        type: 'branch_selected',
        timestamp: Date.now(),
        data: {
          stepId: step.id,
          stepName: step.name,
          branchName: '默认分支',
        },
      });

      console.log(`[StepExecutor] Executing default steps with ${step.defaultSteps.length} steps`);
      const defaultResults = await this.executeSteps(step.defaultSteps, context);
      
      const lastStep = defaultResults[defaultResults.length - 1];
      if (lastStep && lastStep.output) {
        if (typeof lastStep.output === 'string') {
          result.content = lastStep.output;
        } else if (typeof lastStep.output === 'object' && 'content' in lastStep.output) {
          result.content = lastStep.output.content;
        } else {
          Object.assign(result, lastStep.output);
        }
      }
      
      result.matchedBranch = 'default';
    } else {
      console.log(`[StepExecutor] No matching branch and no default steps`);
      result.matchedBranch = null;
    }

    return result;
  }

  /**
   * 执行旧格式 condition（字符串表达式，向后兼容）
   */
  private async executeConditionLegacy(step: Step, context: ExecutionContext): Promise<Record<string, unknown>> {
    const resolvedCondition = this.resolveVariables(step.condition!, context) as string;
    console.log(`[StepExecutor] Evaluating legacy condition: ${resolvedCondition}`);

    const result: Record<string, unknown> = {};
    
    const ifMatch = resolvedCondition.match(/if\s+(.+?)\s+(need_translate\s*===\s*\w+)/);
    const elseMatch = resolvedCondition.match(/else\s+(need_translate\s*===\s*\w+)/);
    
    if (ifMatch) {
      const conditionExpr = ifMatch[1];
      const trueAction = ifMatch[2];
      
      let conditionMet = false;
      
      const langMatch = conditionExpr.match(/lang\s*!==\s*["'](.+?)["']/);
      if (langMatch) {
        const langValue = context.variables.language as string;
        conditionMet = langValue !== langMatch[1];
        console.log(`[StepExecutor] Legacy condition: language="${langValue}" !== "${langMatch[1]}" = ${conditionMet}`);
      }

      if (conditionMet && trueAction) {
        const valueMatch = trueAction.match(/need_translate\s*===\s*(\w+)/);
        if (valueMatch) {
          result.need_translate = valueMatch[1] === 'True';
        }
      } else if (!conditionMet && elseMatch) {
        const valueMatch = elseMatch[1].match(/need_translate\s*===\s*(\w+)/);
        if (valueMatch) {
          result.need_translate = valueMatch[1] === 'True';
        }
      }
    }

    console.log(`[StepExecutor] Legacy condition result:`, result);
    return result;
  }

  /**
   * 执行 transform
   */
  private async executeTransform(step: Step, context: ExecutionContext): Promise<Record<string, unknown>> {
    if (!step.transformation) {
      throw new Error('transformation is required for transform');
    }

    const transformation = this.resolveVariables(step.transformation, context) as string;

    try {
      const func = new Function('variables', 'input', `return ${transformation}`);
      const result = func(context.variables, context.input);
      return { result };
    } catch (error) {
      throw new Error(`Transform failed: ${error}`);
    }
  }

  /**
   * 解析变量引用
   * 支持嵌套属性引用，如 ${variables.apiConfig.apiEndpoint}
   */
  private resolveVariables(value: unknown, context: ExecutionContext): unknown {
    if (typeof value === 'string') {
      console.log(`[StepExecutor] resolveVariables input:`, value.substring(0, 200));
      console.log(`[StepExecutor] context.variables keys:`, Object.keys(context.variables));
      
      const result = value.replace(/\$\{variables\.([\w.]+)\}/g, (_, path) => {
        const v = this.getNestedValue(context.variables, path);
        console.log(`[StepExecutor] Resolving variable '${path}':`, typeof v, v === undefined ? 'undefined' : (typeof v === 'string' ? v.substring(0, 100) : JSON.stringify(v).substring(0, 100)));
        if (v === undefined) return '';
        if (typeof v === 'string') return v;
        if (typeof v === 'object' && v !== null && 'content' in v && typeof (v as any).content === 'string') {
          return (v as any).content;
        }
        return JSON.stringify(v);
      });
      
      console.log(`[StepExecutor] resolveVariables output:`, result.substring(0, 200));
      return result;
    }

    if (Array.isArray(value)) {
      return value.map((v) => this.resolveVariables(v, context));
    }

    if (typeof value === 'object' && value !== null) {
      const resolved: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) {
        resolved[k] = this.resolveVariables(v, context);
      }
      return resolved;
    }

    return value;
  }

  /**
   * 获取嵌套属性值
   * @param obj - 对象
   * @param path - 属性路径，如 "apiConfig.apiEndpoint"
   * @returns 属性值
   */
  private getNestedValue(obj: Record<string, unknown>, path: string): unknown {
    const keys = path.split('.');
    let current: unknown = obj;
    
    for (const key of keys) {
      if (current === null || current === undefined) {
        return undefined;
      }
      if (typeof current === 'object') {
        current = (current as Record<string, unknown>)[key];
      } else {
        return undefined;
      }
    }
    
    return current;
  }
}

export const stepExecutor = new StepExecutor();
