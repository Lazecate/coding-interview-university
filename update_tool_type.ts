import { prisma } from './backend/src/config/database.js';

async function updateToolType() {
  try {
    console.log('Updating markdown_to_json_schema tool execution type...\n');

    const tool = await prisma.tool.findUnique({
      where: { id: 'markdown_to_json_schema' },
    });

    if (!tool) {
      console.log('Tool not found in database');
      return;
    }

    const config = tool.config as any;
    console.log('Current execution type:', config.execution?.type);

    // 更新执行类型为 plugin
    const updatedConfig = {
      ...config,
      execution: {
        ...config.execution,
        type: 'plugin',
      },
    };

    const updatedTool = await prisma.tool.update({
      where: { id: 'markdown_to_json_schema' },
      data: {
        config: updatedConfig,
      },
    });

    console.log('Tool updated successfully!');
    console.log('New execution type:', updatedConfig.execution.type);
    console.log('\nNow you can delete this tool.');
  } catch (error) {
    console.error('Error updating tool:', error);
  } finally {
    await prisma.$disconnect();
  }
}

updateToolType();
