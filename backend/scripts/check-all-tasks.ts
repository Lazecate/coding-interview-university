/**
 * 查看所有任务详情
 */

import { Queue } from 'bullmq';
import { redisConnection } from '../src/queue/config.js';

async function checkAllTasks() {
  const queue = new Queue('tasks', { connection: redisConnection });

  console.log('正在查询所有任务状态...\n');

  // 获取所有类型的任务
  const [activeJobs, waitingJobs, completedJobs, failedJobs] = await Promise.all([
    queue.getActive(),
    queue.getWaiting(),
    queue.getCompleted(),
    queue.getFailed(),
  ]);

  console.log('=== 任务统计 ===');
  console.log(`🔄 执行中: ${activeJobs.length}`);
  console.log(`⏳ 等待中: ${waitingJobs.length}`);
  console.log(`✅ 已完成: ${completedJobs.length}`);
  console.log(`❌ 失败: ${failedJobs.length}`);
  console.log(`总计: ${activeJobs.length + waitingJobs.length + completedJobs.length + failedJobs.length}\n`);

  // 显示执行中的任务
  if (activeJobs.length > 0) {
    console.log('=== 🔄 执行中的任务 ===');
    for (const job of activeJobs) {
      const data = job.data;
      console.log(`\n任务 ID: ${job.id}`);
      console.log(`  - 类型: ${data.taskType}`);
      console.log(`  - Agent: ${data.agentId}`);
      console.log(`  - 聊天: ${data.chatId || 'N/A'}`);
      console.log(`  - 提交: ${new Date(job.timestamp).toLocaleString('zh-CN')}`);
    }
  }

  // 显示等待中的任务
  if (waitingJobs.length > 0) {
    console.log('\n=== ⏳ 等待中的任务 ===');
    for (const job of waitingJobs) {
      const data = job.data;
      console.log(`\n任务 ID: ${job.id}`);
      console.log(`  - 类型: ${data.taskType}`);
      console.log(`  - Agent: ${data.agentId}`);
      console.log(`  - 聊天: ${data.chatId || 'N/A'}`);
      console.log(`  - 提交: ${new Date(job.timestamp).toLocaleString('zh-CN')}`);
    }
  }

  // 显示最近完成的3个任务
  if (completedJobs.length > 0) {
    console.log('\n=== ✅ 最近完成的任务 (最新3个) ===');
    const recentCompleted = completedJobs.slice(-3);
    for (const job of recentCompleted) {
      const data = job.data;
      console.log(`\n任务 ID: ${job.id}`);
      console.log(`  - 类型: ${data.taskType}`);
      console.log(`  - Agent: ${data.agentId}`);
      console.log(`  - 返回: ${job.returnvalue ? JSON.stringify(job.returnvalue).slice(0, 100) : 'N/A'}`);
    }
  }

  // 显示失败的任务
  if (failedJobs.length > 0) {
    console.log('\n=== ❌ 失败的任务 ===');
    for (const job of failedJobs) {
      const data = job.data;
      console.log(`\n任务 ID: ${job.id}`);
      console.log(`  - 类型: ${data.taskType}`);
      console.log(`  - Agent: ${data.agentId}`);
      console.log(`  - 错误: ${job.failedReason || 'Unknown'}`);
    }
  }

  await queue.close();
  process.exit(0);
}

checkAllTasks().catch((error) => {
  console.error('查询失败:', error);
  process.exit(1);
});
