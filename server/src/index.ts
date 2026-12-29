import os from 'node:os';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { getSequelize } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { closePdfBrowser } from './services/pdfService.js';

function getLanAddresses(): string[] {
  const results: string[] = [];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    for (const info of entries ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        results.push(info.address);
      }
    }
  }
  return results;
}

async function bootstrap() {
  const sequelize = getSequelize();
  await sequelize.authenticate();
  console.log(`[db] Connected using dialect=${env.dbDialect}`);

  if (env.dbDialect === 'sqlite') {
    console.warn(
      '[db] Note: For 2+ staff PCs working simultaneously, use MySQL/MariaDB (DB_DIALECT=mysql).'
    );
  }

  await runMigrations(sequelize);

  const app = createApp();
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`[server] Hospital API listening locally on http://localhost:${env.port}`);
    const lanIps = getLanAddresses();
    for (const ip of lanIps) {
      console.log(`[server] Network (LAN) access for other staff PCs: http://${ip}:${env.port}`);
    }
  });

  const shutdown = async () => {
    console.log('[server] Shutting down gracefully...');
    server.close();
    await closePdfBrowser();
    await sequelize.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
