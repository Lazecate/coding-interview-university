import { prisma } from './backend/src/config/database.js';

async function checkCreatedTools() {
  try {
    console.log('Checking recently created tools...\n');

    const tools = await prisma.tool.findMany({
      where: {
        name: {
          contains: 'Markdown到JSON Schema转换工具',
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    console.log(`Found ${tools.length} tools:\n`);

    tools.forEach(tool => {
      console.log('---');
      console.log('ID:', tool.id);
      console.log('Name:', tool.name);
      console.log('Status:', tool.status);
      console.log('Has code:', !!tool.code);
      const config = tool.config as any;
      console.log('Execution type:', config.execution?.type);
      console.log('Created at:', tool.createdAt);
      console.log();
    });

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkCreatedTools();
