import { prisma } from './backend/src/config/database.js';

async function checkWebScraperTool() {
  try {
    console.log('Checking web_scraper tool configuration...\n');
    
    const tools = await prisma.tool.findMany({
      where: {
        OR: [
          { name: 'web_scraper' },
          { name: 'web-scraper' },
        ],
      },
    });

    if (tools.length === 0) {
      console.log('❌ No web scraper tool found');
      return;
    }

    console.log(`✅ Found ${tools.length} web scraper tool(s):\n`);
    
    for (const tool of tools) {
      console.log('Tool ID:', tool.id);
      console.log('Name:', tool.name);
      console.log('Display Name:', tool.displayName);
      console.log('Category:', tool.category);
      console.log('Status:', tool.status);
      console.log('Execution Type:', tool.config?.execution?.type);
      console.log('\nConfig:');
      console.log(JSON.stringify(tool.config, null, 2));
      console.log('\n' + '='.repeat(60) + '\n');
    }

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkWebScraperTool();
