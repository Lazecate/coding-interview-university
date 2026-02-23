import type {
  SkillExecutionRequest,
  SkillExecutionResult,
  SkillDefinition,
  ExecutionContext,
  StepResult,
  ProgressCallback,
  ExecutionEvent,
} from '../../models/skill.types.js';
import { skillService } from '../../services/skill.service.js';
import { workflowParser } from './workflow.parser.js';
import { stepExecutor } from './step.executor.js';
import { prisma } from '../../config/database.js';

/**
 * Skill 执行引擎
 */
export class SkillExecutor {
  /**
   * 执行 Skill
   */
  async execute(
    request: SkillExecutionRequest,
    onProgress?: ProgressCallback
  ): Promise<SkillExecutionResult> {
    const { skillId, workflowId, input, agentId, sessionId } = request;
    const startTime = Date.now();

    const definition = await skillService.getDefinition(skillId);
    if (!definition) {
      return this.createErrorResult(
        `Skill not found: ${skillId}`,
        Date.now() - startTime
      );
    }

    const isAvailable = await skillService.isAvailable(skillId);
    if (!isAvailable) {
      return this.createErrorResult(
        `Skill is not available: ${skillId}`,
        Date.now() - startTime
      );
    }

    const targetWorkflowId = workflowId || definition.defaultWorkflowId;
    const workflow = definition.workflows.find((w) => w.id === targetWorkflowId);

    if (!workflow) {
      return this.createErrorResult(
        `Workflow not found: ${targetWorkflowId}`,
        Date.now() - startTime,
        targetWorkflowId
      );
    }

    this.emitProgress(onProgress, {
      type: 'skill_start',
      timestamp: Date.now(),
      data: {
        skillId,
        skillName: definition.name,
      },
    });

    this.emitProgress(onProgress, {
      type: 'workflow_selected',
      timestamp: Date.now(),
      data: {
        workflowId: targetWorkflowId,
        workflowName: workflow.name,
      },
    });

    const validation = workflowParser.validate(workflow);
    if (!validation.valid) {
      return this.createErrorResult(
        `Invalid workflow: ${validation.errors.join(', ')}`,
        Date.now() - startTime,
        targetWorkflowId
      );
    }

    const parsedSteps = workflowParser.parse(workflow);
    const sortedSteps = workflowParser.buildExecutionGraph(parsedSteps);

    const context: ExecutionContext = {
      skillId,
      workflowId: targetWorkflowId,
      agentId,
      sessionId,
      variables: { ...input },
      input,
      outputFields: {},
    };

    const stepResults: StepResult[] = [];
    let success = true;

    for (const step of sortedSteps) {
      const result = await stepExecutor.execute(step, context, onProgress);
      stepResults.push(result);

      if (result.status === 'failed' && step.onError !== 'continue') {
        success = false;
        break;
      }
    }

    const output = this.extractOutput(definition, context);

    this.emitProgress(onProgress, {
      type: 'skill_complete',
      timestamp: Date.now(),
      data: {
        skillId,
        skillName: definition.name,
        status: success ? 'completed' : 'failed',
        duration: Date.now() - startTime,
        output,
      },
    });

    await this.recordExecution({
      skillId,
      agentId,
      sessionId,
      input,
      output,
      status: success ? 'completed' : 'failed',
      duration: Date.now() - startTime,
    });

    return {
      success,
      output,
      duration: Date.now() - startTime,
      steps: stepResults,
      workflowId: targetWorkflowId,
    };
  }

  /**
   * 发送进度事件
   */
  private emitProgress(onProgress: ProgressCallback | undefined, event: ExecutionEvent): void {
    if (onProgress) {
      try {
        onProgress(event);
      } catch (error) {
        console.error('[SkillExecutor] Progress callback error:', error);
      }
    }
  }

  /**
   * 提取输出
   */
  private extractOutput(definition: SkillDefinition, context: ExecutionContext): Record<string, unknown> {
    const outputSchema = definition.outputSchema;
    const output: Record<string, unknown> = {};

    if (outputSchema.properties) {
      for (const key of Object.keys(outputSchema.properties)) {
        if (context.outputFields[key] !== undefined) {
          output[key] = context.outputFields[key];
        } else if (context.variables[key] !== undefined) {
          output[key] = context.variables[key];
        }
      }
    }

    const cleanedOutput: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(output)) {
      if (typeof value === 'string') {
        cleanedOutput[key] = value;
      } else if (typeof value === 'object' && value !== null) {
        if ('content' in value && typeof (value as any).content === 'string') {
          cleanedOutput[key] = (value as any).content;
        } else {
          cleanedOutput[key] = value;
        }
      } else {
        cleanedOutput[key] = value;
      }
    }

    return cleanedOutput;
  }

  /**
   * 创建错误结果
   */
  private createErrorResult(
    error: string,
    duration: number,
    workflowId?: string
  ): SkillExecutionResult {
    return {
      success: false,
      error,
      duration,
      steps: [],
      workflowId: workflowId || '',
    };
  }

  /**
   * 记录执行结果
   */
  private async recordExecution(params: {
    skillId: string;
    agentId?: string;
    sessionId?: string;
    input: Record<string, unknown>;
    output?: Record<string, unknown>;
    status: string;
    duration: number;
  }) {
    try {
      await prisma.execution.create({
        data: {
          agentId: params.agentId || 'system',
          sessionId: params.sessionId || null,
          skillId: params.skillId,
          type: 'skill',
          input: params.input as any,
          output: params.output as any,
          status: params.status,
          duration: params.duration,
        },
      });
    } catch {
      // 忽略记录错误
    }
  }
}

export const skillExecutor = new SkillExecutor();
