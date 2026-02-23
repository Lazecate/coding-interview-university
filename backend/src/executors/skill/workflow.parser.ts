import type { Workflow, Step } from '../../models/skill.types.js';

/**
 * 解析后的执行步骤
 */
export interface ParsedStep extends Step {
  dependencies: string[];
}

/**
 * Workflow 解析器
 */
export class WorkflowParser {
  /**
   * 解析 Workflow
   */
  parse(workflow: Workflow): ParsedStep[] {
    const parsedSteps: ParsedStep[] = [];

    for (const step of workflow.steps) {
      const dependencies = this.extractDependencies(step);
      parsedSteps.push({
        ...step,
        dependencies,
      });
    }

    return parsedSteps;
  }

  /**
   * 验证 Workflow
   */
  validate(workflow: Workflow): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!workflow.id) {
      errors.push('Workflow id is required');
    }

    if (!workflow.steps || workflow.steps.length === 0) {
      errors.push('Workflow must have at least one step');
    }

    const stepIds = new Set<string>();
    for (const step of workflow.steps) {
      if (!step.id) {
        errors.push(`Step id is required`);
      } else if (stepIds.has(step.id)) {
        errors.push(`Duplicate step id: ${step.id}`);
      } else {
        stepIds.add(step.id);
      }

      if (!step.type) {
        errors.push(`Step ${step.id}: type is required`);
      }

      if (step.type === 'tool_call' && !step.toolId) {
        errors.push(`Step ${step.id}: toolId is required for tool_call`);
      }

      if (step.type === 'llm_call' && !step.prompt) {
        errors.push(`Step ${step.id}: prompt is required for llm_call`);
      }

      if (step.type === 'transform' && !step.transformation) {
        errors.push(`Step ${step.id}: transformation is required for transform`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * 提取 Step 的依赖
   */
  private extractDependencies(step: Step): string[] {
    const dependencies: string[] = [];
    const variablePattern = /\$\{variables\.(\w+)\}/g;

    const extractFromValue = (value: unknown): void => {
      if (typeof value === 'string') {
        let match;
        while ((match = variablePattern.exec(value)) !== null) {
          dependencies.push(match[1]);
        }
      } else if (typeof value === 'object' && value !== null) {
        for (const v of Object.values(value)) {
          extractFromValue(v);
        }
      }
    };

    const extractFromStep = (s: Step): void => {
      if (s.parameters) {
        extractFromValue(s.parameters);
      }

      if (s.prompt) {
        extractFromValue(s.prompt);
      }

      if (s.condition) {
        extractFromValue(s.condition);
      }

      if (s.branches) {
        for (const branch of s.branches) {
          if (branch.condition && branch.condition.variable) {
            dependencies.push(branch.condition.variable);
          }
          for (const branchStep of branch.steps) {
            extractFromStep(branchStep);
          }
        }
      }

      if (s.defaultSteps) {
        for (const defaultStep of s.defaultSteps) {
          extractFromStep(defaultStep);
        }
      }
    };

    extractFromStep(step);

    return [...new Set(dependencies)];
  }

  /**
   * 构建执行图（拓扑排序）
   */
  buildExecutionGraph(steps: ParsedStep[]): ParsedStep[] {
    const sorted: ParsedStep[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const stepMap = new Map<string, ParsedStep>();
    for (const step of steps) {
      stepMap.set(step.id, step);
    }

    const visit = (stepId: string): void => {
      if (visited.has(stepId)) return;
      if (visiting.has(stepId)) {
        throw new Error(`Circular dependency detected: ${stepId}`);
      }

      visiting.add(stepId);

      const step = stepMap.get(stepId);
      if (step) {
        for (const dep of step.dependencies) {
          if (stepMap.has(dep)) {
            visit(dep);
          }
        }
        sorted.push(step);
      }

      visiting.delete(stepId);
      visited.add(stepId);
    };

    for (const step of steps) {
      visit(step.id);
    }

    return sorted;
  }
}

export const workflowParser = new WorkflowParser();
