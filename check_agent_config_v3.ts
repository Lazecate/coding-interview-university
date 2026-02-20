import { prisma } from './backend/src/config/database.js';

async function checkAgentConfig() {
  try {
    const agentId = 'cmlm1cjs20000s6b4xhngtjm5';
    
    console.log('Checking agent configuration...\n');
    
    const agent = await prisma.agent.findUnique({
      where: { id: agentId },
    });

    if (!agent) {
      console.log('❌ Agent not found');
      return;
    }

    console.log('✅ Agent found:');
    console.log('ID:', agent.id);
    console.log('Name:', agent.name);
    console.log('Type:', agent.type);
    console.log('Status:', agent.status);
    console.log('\nConfig:');
    console.log(JSON.stringify(agent.config, null, 2));
    console.log('\nCapabilities:');
    console.log('Type:', agent.config.capabilities?.type);
    console.log('Allowed Tools:', agent.config.capabilities?.allowedTools);
    console.log('Allowed Skills:', agent.config.capabilities?.allowedSkills);

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkAgentConfig();
