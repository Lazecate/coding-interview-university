import type { Step, StepResult, ExecutionContext } from '../../models/skill.types.js';
import { toolExecutor } from '../tool.executor.js';
import { llmService } from '../../llm/index.js';

/**
 * Step 执行器
 */
export class StepExecutor {
  /**
   * 执行 Step
   */
  async execute(step: Step, context: ExecutionContext): Promise<StepResult> {
    const startTime = Date.now();

    try {
      let output: Record<string, unknown>;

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
        default:
          throw new Error(`Unknown step type: ${step.type}`);
      }

      if (step.outputVariable) {
        context.variables[step.outputVariable] = output;
      }

      return {
        stepId: step.id,
        stepName: step.name,
        status: 'completed',
        output,
        duration: Date.now() - startTime,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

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
  private async executeLlmCall(step: Step, context: ExecutionContext): Promise<Record<string, unknown>> {
    if (!step.prompt) {
      throw new Error('prompt is required for llm_call');
    }

    const resolvedPrompt = this.resolveVariables(step.prompt, context) as string;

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

    return {
      content: response.content,
      reasoningContent: response.reasoningContent,
      usage: response.usage,
    };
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
   */
  private resolveVariables(value: unknown, context: ExecutionContext): unknown {
    if (typeof value === 'string') {
      return value.replace(/\$\{variables\.(\w+)\}/g, (_, key) => {
        const v = context.variables[key];
        return v !== undefined ? String(v) : '';
      });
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
}

export const stepExecutor = new StepExecutor();
