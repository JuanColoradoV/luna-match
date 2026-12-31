import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { MatchResponse } from '../../shared/types.ts';
import { buildApp } from '../app.ts';
import { HttpScheduleSource } from '../schedule.ts';
import { buildSchedulerApi } from '../scheduler-api.ts';
import { NOW, request } from './fixtures.ts';

const open: (FastifyInstance | Server)[] = [];
afterEach(async () => {
  for (const s of open.splice(0).reverse()) await s.close();
});

async function scheduler() {
  const api = buildSchedulerApi(NOW);
  open.push(api);
  return api.listen({ port: 0, host: '127.0.0.1' });
}
async function fake(listener: RequestListener) {
  const server = createServer(listener);
  open.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
function matcher(url: string) {
  const app = buildApp({ clock: () => NOW, scheduleSource: new HttpScheduleSource(url, 200) });
  open.push(app);
  return app;
}
const match = async (app: FastifyInstance) =>
  (await app.inject({ method: 'POST', url: '/match', payload: request() })).json<MatchResponse>();

describe('external scheduling API', () => {
  it('ranks with availability read over HTTP, the same as the in-process mock', async () => {
    const local = buildApp({ clock: () => NOW });
    open.push(local);
    const [remote, expected] = [await match(matcher(await scheduler())), await match(local)];
    expect(remote.results.some((r) => r.available)).toBe(true);
    expect(remote.results).toEqual(expected.results);
  });

  it('hides a time booked here, which the scheduling system does not know about', async () => {
    const app = matcher(await scheduler());
    const { match_id, results } = await match(app);
    const pick = results.find((r) => r.openings.length > 0)!;
    const slot_start = pick.openings[0]!.start;
    const payload = { match_id, clinician_id: pick.clinician_id, slot_start };
    expect((await app.inject({ method: 'POST', url: '/appointments', payload })).statusCode).toBe(201);
    const slots = await app.inject({ method: 'GET', url: `/clinicians/${pick.clinician_id}/slots` });
    expect(slots.statusCode).toBe(200);
    expect(slots.body).not.toContain(slot_start);
  });

  it.each<[string, RequestListener]>([
    ['fails', (_req, res) => res.writeHead(500).end()],
    ['sends malformed data', (_req, res) => res.end('{"availability":{"c01":[{"start":"soon"}]}}')],
    ['hangs', () => undefined],
  ])('still matches, without times, when it %s', async (_name, listener) => {
    const { results, notices } = await match(matcher(await fake(listener)));
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => !r.available && r.openings.length === 0)).toBe(true);
    expect(notices.length).toBeGreaterThan(0);
  });

  it('rejects a request without clinicians', async () => {
    expect((await fetch(`${await scheduler()}/v1/availability`)).status).toBe(400);
  });
});
