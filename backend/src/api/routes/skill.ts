import type { FastifyInstance } from 'fastify';
import { skillService } from '../../services/skill.service.js';
import { skillExecutor } from '../../executors/skill/skill.executor.js';
import type { CreateSkillRequest, UpdateSkillRequest, SkillExecutionRequest } from '../../models/skill.types.js';

/**
 * 注册 Skill API 路由
 */
export async function skillRoutes(app: FastifyInstance) {
  /**
   * 创建 Skill
   */
  app.post('/api/skills', async (request, reply) => {
    const body = request.body as CreateSkillRequest;
    try {
      const skill = await skillService.create(body);
      return reply.code(201).send(skill);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return reply.code(400).send({ error: message });
    }
  });

  /**
   * 获取 Skill 列表
   */
  app.get('/api/skills', async (request, reply) => {
    const query = request.query as {
      status?: string;
      skip?: string;
      take?: string;
    };

    const result = await skillService.list({
      status: query.status,
      skip: query.skip ? parseInt(query.skip, 10) : undefined,
      take: query.take ? parseInt(query.take, 10) : undefined,
    });

    return reply.send(result);
  });

  /**
   * 获取单个 Skill
   */
  app.get('/api/skills/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const skill = await skillService.getById(params.id);

    if (!skill) {
      return reply.code(404).send({ error: 'Skill not found' });
    }

    return reply.send(skill);
  });

  /**
   * 更新 Skill
   */
  app.put('/api/skills/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as UpdateSkillRequest;

    try {
      const skill = await skillService.update(params.id, body);
      return reply.send(skill);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return reply.code(404).send({ error: message });
    }
  });

  /**
   * 删除 Skill
   */
  app.delete('/api/skills/:id', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      await skillService.delete(params.id);
      return reply.code(204).send();
    } catch (error) {
      return reply.code(404).send({ error: 'Skill not found' });
    }
  });

  /**
   * 执行 Skill
   */
  app.post('/api/skills/:id/execute', async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as {
      workflowId?: string;
      input: Record<string, unknown>;
      agentId?: string;
      sessionId?: string;
    };

    const executionRequest: SkillExecutionRequest = {
      skillId: params.id,
      workflowId: body.workflowId,
      input: body.input || {},
      agentId: body.agentId,
      sessionId: body.sessionId,
    };

    const result = await skillExecutor.execute(executionRequest);

    if (!result.success) {
      return reply.code(400).send(result);
    }

    return reply.send(result);
  });

  /**
   * 启用 Skill
   */
  app.post('/api/skills/:id/enable', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const skill = await skillService.enable(params.id);
      return reply.send(skill);
    } catch (error) {
      return reply.code(404).send({ error: 'Skill not found' });
    }
  });

  /**
   * 禁用 Skill
   */
  app.post('/api/skills/:id/disable', async (request, reply) => {
    const params = request.params as { id: string };

    try {
      const skill = await skillService.disable(params.id);
      return reply.send(skill);
    } catch (error) {
      return reply.code(404).send({ error: 'Skill not found' });
    }
  });
}
