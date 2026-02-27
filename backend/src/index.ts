import 'dotenv/config';
import { createApp } from './app.js';
import { startAllFeishuWSClients } from './connectors/feishu/index.js';

/**
 * 应用入口
 */
async function main() {
  const app = await createApp();

  const port = parseInt(process.env.PORT || '3000', 10);
  const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : 'localhost';

  try {
    await app.listen({ port, host });
    console.log(`🚀 Server is running on http://${host}:${port}`);
    
    await startAllFeishuWSClients();
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
