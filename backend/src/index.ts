import 'dotenv/config';
import { createApp } from './app.js';
import { startAllFeishuWSClients } from './connectors/feishu/index.js';
import { startWorker } from './worker/index.js';
import { startMemoryWorker } from './worker/memory.worker.js';
import { startKnowledgeWorker } from './worker/knowledge.worker.js';

/**
 * 应用入口
 */
async function main() {
  const app = await createApp();

  const port = parseInt(process.env.PORT || '3000', 10);
  const host = '0.0.0.0';

  try {
    await app.listen({ port, host });
    console.log(`🚀 Server is running on http://${host}:${port}`);
    
    await startAllFeishuWSClients();

    if (process.env.ENABLE_WORKER !== 'false') {
      const concurrency = parseInt(process.env.WORKER_CONCURRENCY || '1', 10);
      startWorker(concurrency);
      startMemoryWorker();
      startKnowledgeWorker();
      console.log(`👷 Workers started (main + memory + knowledge)`);
    }
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
