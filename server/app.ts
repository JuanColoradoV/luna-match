import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyServerOptions } from 'fastify';
import { z } from 'zod';
import type {
  ApiError, ClinicianLoadRow, ExplainResponse, MatchAudit, MatchRequest, MatchResponse,
  OpsConfig, SimulateResponse, Slot, SwitchResponse,
} from '../shared/types.ts';
import { BASE_WEIGHTS, ENGINE_VERSION, RULES, THRESHOLDS } from './config.ts';
import { buildNotices, explainTopMatch, SCHEDULE_NOTICE, toMatchedClinician } from './engine/explanation.ts';
import { runMatch, toScoredCandidate } from './engine/match.ts';
import { FailingScheduleSource, MockScheduleSource, type ScheduleSource } from './schedule.ts';
import { AlreadyBookedError, ClinicianFullError, SlotTakenError, Store } from './store.ts';
import { decideSwitch } from './switching.ts';
import {
  appointmentSchema, clinicianFilterSchema, fieldErrors, matchRequestSchema, simulateSchema, switchSchema,
} from './validation.ts';

export interface AppOptions {
  dbPath?: string;
  clock?: () => Date;
  scheduleSource?: ScheduleSource;
  scheduleTimeoutMs?: number;
  /** Directory of the built web app; ignored when it does not exist. */
  webDir?: string;
  logger?: FastifyServerOptions['logger'];
}

const SLOT_GONE = 'That time is no longer available. Please choose another one.';

const sendError = (reply: FastifyReply, status: number, error: string, message: string, fields?: Record<string, string>) =>
  reply.code(status).send({ error, message, ...(fields && { fields }) } satisfies ApiError);
const notFound = (reply: FastifyReply, message: string) => sendError(reply, 404, 'not_found', message);

const SECURITY_HEADERS = {
  'content-security-policy':
    "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'x-robots-tag': 'noindex',
};

/** Request logs keep the route pattern only: no IP address, query string or ids. */
export const privateLogger = {
  serializers: {
    req: (req: { method?: string; routeOptions?: { url?: string } }) => ({
      method: req.method,
      route: req.routeOptions?.url ?? 'unmatched',
    }),
  },
};

export function buildApp(options: AppOptions = {}): FastifyInstance {
  const clock = options.clock ?? (() => new Date());
  const store = new Store(options.dbPath ?? ':memory:', clock());
  const schedule =
    options.scheduleSource ?? new MockScheduleSource(undefined, clock());
  const app = Fastify({ logger: options.logger ?? false });
  app.addHook('onClose', async () => store.close());
  app.addHook('onSend', async (req, reply) => {
    reply.headers(SECURITY_HEADERS);
    // Answers about care must not stay in a shared or browser cache.
    if (!reply.getHeader('content-type')?.toString().match(/html|javascript|css|font|image/)) {
      reply.header('cache-control', 'no-store');
    }
  });

  /** null means the scheduling system is down or too slow; matching carries on without it. */
  async function openSlots(source: ScheduleSource, ids: string[], now: Date): Promise<Record<string, Slot[]> | null> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      const limit = options.scheduleTimeoutMs ?? THRESHOLDS.scheduleTimeoutMs;
      timer = setTimeout(() => reject(new Error(`No answer within ${limit} ms`)), limit);
    });
    try {
      const open = await Promise.race([source.getOpenSlots(ids, now), timeout]);
      // Bookings made here are not in the scheduling system, so they are removed from its answer.
      const isBooked = store.bookedSlots();
      return Object.fromEntries(
        Object.entries(open).map(([id, slots]) => [id, slots.filter((slot) => !isBooked(id, slot))]),
      );
    } catch (error) {
      app.log.warn({ err: error }, 'schedule source failed');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function engineInput(request: MatchRequest, source: ScheduleSource, now: Date) {
    const clinicians = store.clinicians();
    const slots = await openSlots(source, clinicians.map((c) => c.id), now);
    return { request, clinicians, loads: store.loads(now), slots, now };
  }

  app.setErrorHandler((error, req, reply) => {
    if (error instanceof z.ZodError) {
      return sendError(reply, 400, 'invalid_request', 'Please check the highlighted fields.', fieldErrors(error));
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status < 500) return sendError(reply, status, 'invalid_request', 'We could not read that request.');
    req.log.error(error);
    return sendError(reply, 500, 'server_error', 'Something went wrong on our side. Please try again.');
  });

  async function routes(api: FastifyInstance) {
    api.get('/health', async () => ({ status: 'ok' }));

    api.post('/match', async (req) => {
      const { session_id, ...request } = matchRequestSchema.parse(req.body);
      const startedAt = performance.now();
      const now = clock();
      const result = runMatch(await engineInput(request, schedule, now));
      const audit: MatchAudit = {
        match_id: `m_${randomUUID()}`,
        created_at: now.toISOString(),
        engine_version: ENGINE_VERSION,
        request: result.request,
        weights: result.weights,
        funnel: result.funnel,
        relaxed: result.relaxed,
        schedule_status: result.schedule_status,
        candidates: result.ranked.map(toScoredCandidate),
        duration_ms: Math.round((performance.now() - startedAt) * 100) / 100,
      };
      store.recordMatch(audit, session_id);
      return {
        match_id: audit.match_id,
        timezone: result.timezone,
        results: result.ranked.slice(0, THRESHOLDS.maxResults).map((r) => toMatchedClinician(result, r, now)),
        relaxed: result.relaxed,
        relaxation_options: result.relaxation_options,
        schedule_status: result.schedule_status,
        notices: buildNotices(result),
        care_navigation: result.ranked.length === 0,
      } satisfies MatchResponse;
    });

    api.get<{ Querystring: { match_id?: string } }>('/match/explain', async (req, reply) => {
      const audit = store.audit(req.query.match_id || undefined);
      if (!audit) return notFound(reply, 'We could not find that match.');
      const topId = audit.candidates[0]?.clinician_id ?? null;
      return {
        match_id: audit.match_id,
        clinician_id: topId,
        explanation: explainTopMatch(audit, topId ? store.clinician(topId) : undefined),
      } satisfies ExplainResponse;
    });

    api.get('/clinicians', async (req) => {
      const f = clinicianFilterSchema.parse(req.query);
      return {
        clinicians: store.clinicians().filter(
          (c) =>
            (!f.state || c.licensed_states.includes(f.state)) &&
            (!f.language || c.languages.includes(f.language)) &&
            (!f.gender || c.gender === f.gender) &&
            (!f.specialty || c.specialties.includes(f.specialty)) &&
            (!f.appointment_type || c.appointment_types.includes(f.appointment_type)),
        ),
      };
    });

    api.get<{ Params: { id: string } }>('/clinicians/:id/slots', async (req, reply) => {
      const { id } = req.params;
      if (!store.clinician(id)) return notFound(reply, 'We could not find that clinician.');
      const slots = await openSlots(schedule, [id], clock());
      if (!slots) return sendError(reply, 503, 'schedule_unavailable', SCHEDULE_NOTICE);
      return { slots: slots[id] ?? [] };
    });

    api.delete<{ Params: { id: string } }>('/appointments/:id', async (req, reply) =>
      store.cancel(req.params.id) ? { cancelled: true } : notFound(reply, 'We could not find that booking.'),
    );

    api.post('/appointments', async (req, reply) => {
      const body = appointmentSchema.parse(req.body);
      const audit = store.audit(body.match_id);
      if (!audit) return notFound(reply, 'We could not find that match.');
      // Only clinicians the patient was actually shown can be booked from this match.
      const shown = audit.candidates.slice(0, THRESHOLDS.maxResults);
      const clinician = store.clinician(body.clinician_id);
      if (!clinician || !shown.some((c) => c.clinician_id === clinician.id)) {
        return notFound(reply, 'That clinician is not part of this match.');
      }
      const slots = await openSlots(schedule, [clinician.id], clock());
      if (!slots) return sendError(reply, 503, 'schedule_unavailable', SCHEDULE_NOTICE);
      const wanted = Date.parse(body.slot_start);
      const slot = slots[clinician.id]?.find((s) => Date.parse(s.start) === wanted);
      if (!slot) return sendError(reply, 409, 'slot_unavailable', SLOT_GONE);
      try {
        return reply.code(201).send(store.book(audit.match_id, clinician, slot.start, slot.duration_minutes));
      } catch (error) {
        if (error instanceof SlotTakenError) return sendError(reply, 409, 'slot_unavailable', SLOT_GONE);
        if (error instanceof ClinicianFullError) {
          return sendError(reply, 409, 'clinician_full', 'This clinician just reached a full caseload. Please choose another clinician.');
        }
        if (error instanceof AlreadyBookedError) {
          return sendError(reply, 409, 'already_booked', 'You already booked an appointment from these results.');
        }
        throw error;
      }
    });

    api.post('/switch', async (req, reply) => {
      const body = switchSchema.parse(req.body);
      if (!store.clinician(body.clinician_id)) return notFound(reply, 'We could not find that clinician.');
      const outcome: SwitchResponse = decideSwitch(body.feedback);
      store.recordSwitch(body, outcome, clock());
      return outcome;
    });

    api.get('/ops/config', async () => ({
      engine_version: ENGINE_VERSION,
      weights: BASE_WEIGHTS,
      rules: Object.entries(RULES).map(([id, description]) => ({ id, description })),
    }) satisfies OpsConfig);

    api.get('/ops/matches', async () => store.auditSummaries());

    api.get<{ Params: { id: string } }>('/ops/matches/:id', async (req, reply) => {
      return store.audit(req.params.id) ?? notFound(reply, 'We could not find that match.');
    });

    api.get('/ops/load', async () => {
      const loads = store.loads(clock());
      return {
        clinicians: store.clinicians().map((c): ClinicianLoadRow => {
          const load = loads[c.id]!;
          return { ...load, full_name: c.full_name, utilization: load.active_patients / load.capacity };
        }),
      };
    });

    // Read-only: no audit row, no exposure counted.
    api.post('/ops/simulate', async (req) => {
      const body = simulateSchema.parse(req.body);
      const now = clock();
      const live = await engineInput(body.request, schedule, now);
      const baseline = runMatch(live);
      const simulated = runMatch({
        ...live,
        weights: body.weights,
        slots: body.schedule_outage
          ? await openSlots(new FailingScheduleSource(), [], now)
          : live.slots,
      });
      return {
        baseline: baseline.ranked.map(toScoredCandidate),
        simulated: simulated.ranked.map(toScoredCandidate),
        effective_weights: simulated.weights,
        schedule_status: simulated.schedule_status,
      } satisfies SimulateResponse;
    });
  }

  app.register(routes);
  app.register(routes, { prefix: '/api' });

  const webDir = options.webDir && existsSync(join(options.webDir, 'index.html')) ? options.webDir : null;
  if (webDir) app.register(fastifyStatic, { root: webDir, wildcard: false });

  app.setNotFoundHandler((req, reply) => {
    const isPage =
      req.method === 'GET' && !/^\/api(\/|\?|$)/.test(req.url) && req.headers.accept?.includes('text/html');
    if (webDir && isPage) return reply.sendFile('index.html');
    return notFound(reply, 'There is nothing at this address.');
  });

  return app;
}
