/**
 * 查看最近的消息处理记录
 */

import { prisma } from '../src/config/database.js';

async function checkRecentMessages() {
  console.log('查询最近的消息处理记录...\n');

  // 查询最近的任务
  const recentTasks = await prisma.task.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  console.log('=== 最近10个任务 ===\n');
  for (const task of recentTasks) {
    console.log(`任务: ${task.taskId}`);
    console.log(`  - 类型: ${task.taskType}`);
    console.log(`  - 状态: ${task.status}`);
    console.log(`  - Agent: ${task.agentId}`);
    console.log(`  - 聊天: ${task.chatId || 'N/A'}`);
    console.log(`  - 创建: ${task.createdAt.toLocaleString('zh-CN')}`);
    console.log(`  - 耗时: ${task.duration ? task.duration + 'ms' : 'N/A'}`);
    if (task.error) {
      console.log(`  - 错误: ${task.error}`);
    }
    console.log('');
  }

  // 统计今天的任务
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const todayStats = await prisma.task.groupBy({
    by: ['status'],
    where: {
      createdAt: { gte: today },
    },
    _count: { status: true },
  });

  console.log('=== 今日任务统计 ===');
  for (const stat of todayStats) {
    console.log(`  ${stat.status}: ${stat._count.status}`);
  }

  await prisma.$disconnect();
  process.exit(0);
}

checkRecentMessages().catch((error) => {
  console.error('查询失败:', error);
  process.exit(1);
});
