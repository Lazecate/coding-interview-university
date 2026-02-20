import { prisma } from './backend/src/config/database.js';

async function listAllTools() {
  try {
    console.log('Listing all available tools...\n');
    
    const tools = await prisma.tool.findMany({
      where: { status: 'active' },
      orderBy: { name: 'asc' },
    });

    if (tools.length === 0) {
      console.log('❌ No active tools found');
      return;
    }

    console.log(`✅ Found ${tools.length} active tool(s):\n`);
    
    for (const tool of tools) {
      console.log(`Tool ID: ${tool.id}`);
      console.log(`Name: ${tool.name}`);
      console.log(`Display Name: ${tool.displayName}`);
      console.log(`Category: ${tool.category}`);
      console.log(`Execution Type: ${tool.config?.execution?.type}`);
      console.log(`Status: ${tool.status}`);
      console.log('');
    }

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

listAllTools();
