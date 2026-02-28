/**
 * 清理任务队列脚本
 * 用于清理积压的等待中和失败的任务
 */

import { Queue } from 'bullmq';
import { redisConnection } from '../src/queue/config.js';

async function cleanupTasks() {
  const queue = new Queue('tasks', { connection: redisConnection });

  console.log('正在检查任务队列状态...\n');

  // 获取队列统计
  const jobCounts = await queue.getJobCounts(
    'waiting',
    'active',
    'completed',
    'failed',
    'delayed',
    'paused'
  );

  console.log('队列状态:');
  console.log(`  - 等待中 (waiting): ${jobCounts.waiting}`);
  console.log(`  - 执行中 (active): ${jobCounts.active}`);
  console.log(`  - 已完成 (completed): ${jobCounts.completed}`);
  console.log(`  - 失败 (failed): ${jobCounts.failed}`);
  console.log(`  - 延迟 (delayed): ${jobCounts.delayed}`);
  console.log(`  - 暂停 (paused): ${jobCounts.paused}`);
  console.log();

  // 清理等待中的任务
  if (jobCounts.waiting > 0) {
    console.log(`正在清理 ${jobCounts.waiting} 个等待中的任务...`);
    const waitingJobs = await queue.getWaiting();
    for (const job of waitingJobs) {
      await job.remove();
    }
    console.log('✓ 等待中的任务已清理\n');
  }

  // 清理失败的任务
  if (jobCounts.failed > 0) {
    console.log(`正在清理 ${jobCounts.failed} 个失败的任务...`);
    const failedJobs = await queue.getFailed();
    for (const job of failedJobs) {
      await job.remove();
    }
    console.log('✓ 失败的任务已清理\n');
  }

  // 清理已完成的任务（保留最近100个）
  if (jobCounts.completed > 100) {
    console.log(`正在清理已完成的任务（保留最近100个）...`);
    await queue.clean(0, 100, 'completed');
    console.log('✓ 已完成的任务已清理\n');
  }

  // 最终状态
  const finalCounts = await queue.getJobCounts(
    'waiting',
    'active',
    'completed',
    'failed'
  );

  console.log('清理后队列状态:');
  console.log(`  - 等待中: ${finalCounts.waiting}`);
  console.log(`  - 执行中: ${finalCounts.active}`);
  console.log(`  - 已完成: ${finalCounts.completed}`);
  console.log(`  - 失败: ${finalCounts.failed}`);

  await queue.close();
  console.log('\n✅ 任务队列清理完成');
  process.exit(0);
}

cleanupTasks().catch((error) => {
  console.error('清理失败:', error);
  process.exit(1);
});
