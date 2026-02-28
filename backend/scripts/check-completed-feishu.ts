/**
 * 查看最近完成的飞书消息任务
 */

import { Queue } from 'bullmq';
import { redisConnection } from '../src/queue/config.js';

async function checkCompletedFeishu() {
  const queue = new Queue('tasks', { connection: redisConnection });

  console.log('=== 最近完成的飞书消息任务 ===\n');

  // 获取所有已完成的任务
  const completedJobs = await queue.getCompleted();
  
  // 过滤出飞书消息任务，按时间倒序
  const feishuJobs = completedJobs
    .filter(job => job.data.taskType === 'feishu_message')
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5);

  console.log(`找到 ${feishuJobs.length} 个最近完成的飞书消息任务:\n`);

  for (const job of feishuJobs) {
    const result = job.returnvalue;
    console.log(`任务 ID: ${job.id}`);
    console.log(`  - Agent: ${job.data.agentId}`);
    console.log(`  - 聊天: ${job.data.chatId}`);
    console.log(`  - 提交: ${new Date(job.timestamp).toLocaleString('zh-CN')}`);
    console.log(`  - 完成: ${job.finishedOn ? new Date(job.finishedOn).toLocaleString('zh-CN') : 'N/A'}`);
    console.log(`  - 成功: ${result?.success || false}`);
    console.log(`  - 结果: ${result ? JSON.stringify(result).slice(0, 100) : 'N/A'}`);
    console.log('');
  }

  await queue.close();
  process.exit(0);
}

checkCompletedFeishu().catch((error) => {
  console.error('查询失败:', error);
  process.exit(1);
});
