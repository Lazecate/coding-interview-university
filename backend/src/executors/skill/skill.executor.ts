import type {
  SkillExecutionRequest,
  SkillExecutionResult,
  SkillDefinition,
  ExecutionContext,
  StepResult,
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
  async execute(request: SkillExecutionRequest): Promise<SkillExecutionResult> {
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
    };

    const stepResults: StepResult[] = [];
    let success = true;

    for (const step of sortedSteps) {
      const result = await stepExecutor.execute(step, context);
      stepResults.push(result);

      if (result.status === 'failed' && step.onError !== 'continue') {
        success = false;
        break;
      }
    }

    const output = this.extractOutput(definition, context);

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
   * 提取输出
   */
  private extractOutput(definition: SkillDefinition, context: ExecutionContext): Record<string, unknown> {
    const outputSchema = definition.outputSchema;
    const output: Record<string, unknown> = {};

    if (outputSchema.properties) {
      for (const key of Object.keys(outputSchema.properties)) {
        if (context.variables[key] !== undefined) {
          output[key] = context.variables[key];
        }
      }
    }

    return output;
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
