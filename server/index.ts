import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { buildApp, privateLogger } from './app.ts';
import { HttpScheduleSource } from './schedule.ts';
import { buildSchedulerApi } from './scheduler-api.ts';

/** The dummy scheduling API listens on this machine only, unless a real address is configured. */
const scheduler = process.env.SCHEDULE_API_URL ? null : buildSchedulerApi();
await scheduler?.listen({ port: 0, host: '127.0.0.1' });
const scheduleUrl =
  process.env.SCHEDULE_API_URL ?? `http://127.0.0.1:${(scheduler?.server.address() as AddressInfo).port}`;

const app = buildApp({
  dbPath: process.env.DATABASE_PATH,
  webDir: process.env.NODE_ENV === 'production' ? resolve(process.cwd(), 'dist/web') : undefined,
  logger: privateLogger,
  scheduleSource: new HttpScheduleSource(scheduleUrl),
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void Promise.all([app.close(), scheduler?.close()]).then(() => process.exit(0)));
}

try {
  await app.listen({ port: Number(process.env.PORT ?? 3001), host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
