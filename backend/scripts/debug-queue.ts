/**
 * 调试队列状态 - 详细检查所有任务
 */

import { Queue } from 'bullmq';
import { redisConnection } from '../src/queue/config.js';

async function debugQueue() {
  const queue = new Queue('tasks', { connection: redisConnection });

  console.log('=== 详细队列状态检查 ===\n');

  // 获取所有类型的任务数量
  const jobCounts = await queue.getJobCounts(
    'waiting',
    'active', 
    'completed',
    'failed',
    'delayed',
    'paused',
    'prioritized'
  );

  console.log('BullMQ 任务计数:');
  console.log(JSON.stringify(jobCounts, null, 2));
  console.log('');

  // 获取所有任务ID
  const allJobs = await queue.getJobs(['waiting', 'active', 'delayed', 'prioritized']);
  console.log(`未完成的任务总数: ${allJobs.length}\n`);

  for (const job of allJobs) {
    const state = await job.getState();
    console.log(`任务 ${job.id}: ${state}`);
    console.log(`  - 类型: ${job.data.taskType}`);
    console.log(`  - Agent: ${job.data.agentId}`);
    console.log(`  - 聊天: ${job.data.chatId}`);
    console.log(`  - 提交: ${new Date(job.timestamp).toLocaleString('zh-CN')}`);
    console.log(`  - 延迟: ${job.delay || 0}ms`);
    console.log(`  - 优先级: ${job.priority || 'default'}`);
    console.log('');
  }

  await queue.close();
  process.exit(0);
}

debugQueue().catch((error) => {
  console.error('查询失败:', error);
  process.exit(1);
});
