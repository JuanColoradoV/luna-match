import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { MockScheduleSource } from './schedule.ts';

const query = z.object({
  clinician_ids: z.string().min(1).transform((ids) => ids.split(',')),
  from: z.iso.datetime(),
});

/**
 * Dummy external scheduling system. It shares no state with the matching service, which reaches it only over HTTP.
 * Set SCHEDULE_API_URL to use another server with the same contract instead.
 */
export function buildSchedulerApi(started: Date = new Date()): FastifyInstance {
  const app = Fastify();
  const calendar = new MockScheduleSource(() => false, started);
  app.get('/v1/availability', async (req, reply) => {
    const parsed = query.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    const { clinician_ids, from } = parsed.data;
    return { as_of: new Date().toISOString(), availability: await calendar.getOpenSlots(clinician_ids, new Date(from)) };
  });
  return app;
}
