import { prisma } from './backend/src/config/database.js';

async function checkAllTools() {
  try {
    console.log('Checking all tools in database...\n');

    const tools = await prisma.tool.findMany();
    console.log(`Found ${tools.length} tools in database:`);
    
    tools.forEach(tool => {
      console.log('\n---');
      console.log('ID:', tool.id);
      console.log('Name:', tool.name);
      console.log('Status:', tool.status);
      const config = tool.config as any;
      console.log('Execution type:', config.execution?.type);
      console.log('Has code:', !!tool.code);
      console.log('Created at:', tool.createdAt);
    });

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkAllTools();
