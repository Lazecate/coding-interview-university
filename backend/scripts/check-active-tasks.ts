/**
 * 查看活跃任务详情
 */

import { Queue } from 'bullmq';
import { redisConnection } from '../src/queue/config.js';

async function checkActiveTasks() {
  const queue = new Queue('tasks', { connection: redisConnection });

  console.log('正在查询活跃任务...\n');

  // 获取活跃任务
  const activeJobs = await queue.getActive();
  
  if (activeJobs.length === 0) {
    console.log('当前没有活跃任务');
  } else {
    console.log(`当前有 ${activeJobs.length} 个活跃任务:\n`);
    
    for (const job of activeJobs) {
      const data = job.data;
      
      console.log(`任务 ID: ${job.id}`);
      console.log(`  - 类型: ${data.taskType}`);
      console.log(`  - Agent ID: ${data.agentId}`);
      console.log(`  - 聊天 ID: ${data.chatId || 'N/A'}`);
      console.log(`  - 提交时间: ${new Date(job.timestamp).toLocaleString('zh-CN')}`);
      console.log(`  - 处理次数: ${job.attemptsMade + 1}/${job.opts.attempts || 1}`);
      console.log('');
    }
  }

  // 同时显示等待中的任务
  const waitingJobs = await queue.getWaiting();
  if (waitingJobs.length > 0) {
    console.log(`\n还有 ${waitingJobs.length} 个任务在等待中:\n`);
    for (const job of waitingJobs) {
      const data = job.data;
      console.log(`  - 任务 ${job.id}: ${data.taskType} (Agent: ${data.agentId})`);
    }
  }

  await queue.close();
  process.exit(0);
}

checkActiveTasks().catch((error) => {
  console.error('查询失败:', error);
  process.exit(1);
});
