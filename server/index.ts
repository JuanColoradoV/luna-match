import { resolve } from 'node:path';
import { buildApp, privateLogger } from './app.ts';

const app = buildApp({
  dbPath: process.env.DATABASE_PATH,
  webDir: process.env.NODE_ENV === 'production' ? resolve(process.cwd(), 'dist/web') : undefined,
  logger: privateLogger,
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}

try {
  await app.listen({ port: Number(process.env.PORT ?? 3001), host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
