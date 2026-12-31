import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { ClinicianLoadRow, MatchResponse } from '../../shared/types.ts';
import { buildApp, privateLogger, type AppOptions } from '../app.ts';
import { FailingScheduleSource } from '../schedule.ts';
import { NOW, request } from './fixtures.ts';

let app: FastifyInstance;
const start = (options: AppOptions = {}) => buildApp({ clock: () => NOW, ...options });
beforeEach(() => {
  app = start();
});
afterEach(() => app.close());

const get = (url: string) => app.inject({ method: 'GET', url });
const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
const doMatch = async (over = {}) => (await post('/api/match', request(over))).json<MatchResponse>();
const weights = { availability: 30, insurance: 25, specialty: 20, load: 15, time_fit: 10 };

describe('POST /match', () => {
  it('returns ranked, patient-safe results at both paths', async () => {
    for (const url of ['/match', '/api/match']) {
      const res = await post(url, request({ language: 'spanish', urgency_level: 'immediate' }));
      expect(res.statusCode).toBe(200);
      const body = res.json<MatchResponse>();
      expect(body.timezone).toBe('America/Chicago');
      expect(body.results.length).toBeGreaterThan(1);
      expect(body.results.length).toBeLessThanOrEqual(10);
      expect(body.results.map((r) => r.rank)).toEqual(body.results.map((_, i) => i + 1));
      for (const banned of ['"weights"', '"weight"', '"factors"', '"points"', '"raw"', '"load"', '"match_count"', '"active_patients"', '"capacity"', '"rules_applied"']) {
        expect(res.body).not.toContain(banned);
      }
      expect(res.body).not.toContain('—');
    }
  });

  it('trims and dedupes input and defaults the arrays', async () => {
    const res = await post('/match', { state: ' TX ', language: 'english', insurance_provider: 'self_pay', appointment_type: 'therapy', urgency_level: 'flexible' });
    expect(res.statusCode).toBe(200);
    const body = await doMatch({ clinical_needs: ['anxiety', ' anxiety'] });
    const audit = (await get(`/ops/matches/${body.match_id}`)).json();
    expect(audit.request.clinical_needs).toEqual(['anxiety']);
  });

  it('keeps clinical needs out of the medication audit', async () => {
    const body = await doMatch({ appointment_type: 'medication', clinical_needs: ['ocd'] });
    const audit = (await get(`/api/ops/matches/${body.match_id}`)).json();
    expect(audit.request.clinical_needs).toEqual([]);
    expect(audit.weights.specialty).toBe(0);
    expect(audit.funnel[0]).toEqual({ step: 'All clinicians', remaining: 36 });
  });

  it('explains each invalid field', async () => {
    const res = await post('/match', { state: 'ZZ', clinical_needs: ['nope'] });
    expect(res.statusCode).toBe(400);
    expect(Object.keys(res.json().fields).sort()).toEqual(['appointment_type', 'clinical_needs', 'insurance_provider', 'language', 'state', 'urgency_level']);
    expect(res.json().fields.state).toBe('Choose a state we serve.');
  });

  it('answers malformed JSON with an ApiError', async () => {
    const res = await app.inject({ method: 'POST', url: '/match', payload: '{', headers: { 'content-type': 'application/json' } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'invalid_request' });
  });

  it('offers to widen preferences and only does so with consent', async () => {
    const alaska = { state: 'AK', language: 'mandarin', gender_preference: 'male' as const };
    const strict = await doMatch(alaska);
    expect(strict).toMatchObject({ results: [], relaxed: [], care_navigation: true });
    expect(strict.relaxation_options).toEqual([{ relax: ['gender', 'language'], count: expect.any(Number) }]);
    const agreed = await doMatch({ ...alaska, allow_relaxing: ['language', 'gender', 'gender'] });
    expect(agreed.results).toHaveLength(strict.relaxation_options[0]!.count);
    expect(agreed).toMatchObject({ relaxed: ['gender', 'language'], relaxation_options: [], care_navigation: false });
    const bad = await post('/match', { ...request(), allow_relaxing: ['state'] });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().fields).toHaveProperty('allow_relaxing');
  });

  it('keeps working when the schedule system is down', async () => {
    await app.close();
    app = start({ scheduleSource: new FailingScheduleSource() });
    const body = await doMatch();
    expect(body.schedule_status).toBe('unavailable');
    expect(body.results.length).toBeGreaterThan(0);
    expect(body.results.every((r) => !r.available && r.openings.length === 0)).toBe(true);
    expect(body.notices).toContain('We cannot confirm appointment times right now.');
    const id = body.results[0]!.clinician_id;
    expect((await get(`/clinicians/${id}/slots`)).statusCode).toBe(503);
  });

  it('still matches when the schedule source hangs', async () => {
    await app.close();
    app = start({ scheduleSource: { getOpenSlots: () => new Promise(() => {}) }, scheduleTimeoutMs: 20 });
    const body = await doMatch();
    expect(body.schedule_status).toBe('unavailable');
    expect(body.results.length).toBeGreaterThan(0);
  });

  it('counts a clinician once per session, however often the search is refined', async () => {
    const total = async () =>
      (await get('/ops/load')).json().clinicians.reduce((sum: number, c: { match_count: number }) => sum + c.match_count, 0);
    const before = await total();
    await doMatch({ session_id: 's1' });
    const once = await total();
    await doMatch({ session_id: 's1' });
    expect(once).toBe(before + 3);
    expect(await total()).toBe(once);
    await doMatch({ session_id: 's2' });
    expect(await total()).toBeGreaterThan(once);
  });

  it('counts exposure for the top three only', async () => {
    const count = async () =>
      new Map<string, number>((await get('/ops/load')).json().clinicians.map((c: { clinician_id: string; match_count: number }) => [c.clinician_id, c.match_count]));
    const before = await count();
    const body = await doMatch();
    const after = await count();
    const changed = [...after].filter(([id, n]) => n !== before.get(id)).map(([id]) => id);
    expect(changed.sort()).toEqual(body.results.slice(0, 3).map((r) => r.clinician_id).sort());
  });
});

describe('other endpoints', () => {
  it('reports health', async () => {
    expect((await get('/health')).json()).toEqual({ status: 'ok' });
    expect((await get('/api/health')).json()).toEqual({ status: 'ok' });
  });

  it('explains a match, defaulting to the latest', async () => {
    expect((await get('/match/explain')).statusCode).toBe(404);
    const first = await doMatch();
    const second = await doMatch({ language: 'spanish' });
    expect((await get('/match/explain')).json().match_id).toBe(second.match_id);
    const res = (await get(`/api/match/explain?match_id=${first.match_id}`)).json();
    expect(res.clinician_id).toBe(first.results[0]!.clinician_id);
    expect(res.explanation).toContain(first.results[0]!.full_name);
    expect((await get('/match/explain?match_id=nope')).statusCode).toBe(404);
  });

  it('filters clinicians without exposing load', async () => {
    const res = await get('/clinicians?state=TX&language=spanish&gender=female&specialty=anxiety&appointment_type=therapy');
    const { clinicians } = res.json();
    expect(clinicians.length).toBeGreaterThan(0);
    for (const c of clinicians) expect(c.languages).toContain('spanish');
    expect(res.body).not.toContain('capacity');
    expect((await get('/clinicians')).json().clinicians).toHaveLength(36);
    expect((await get('/clinicians?state=ZZ')).statusCode).toBe(400);
  });

  it('lists slots for a clinician', async () => {
    expect((await get('/clinicians/c01/slots')).json().slots.length).toBeGreaterThan(0);
    expect((await get('/clinicians/zzz/slots')).statusCode).toBe(404);
  });

  it('books a slot once and grows the caseload', async () => {
    const body = await doMatch();
    const top = body.results[0]!;
    const booking = { match_id: body.match_id, clinician_id: top.clinician_id, slot_start: top.openings[0]!.start };
    const active = async () =>
      (await get('/ops/load')).json().clinicians.find((c: { clinician_id: string }) => c.clinician_id === top.clinician_id).active_patients;
    const before = await active();
    const first = await post('/api/appointments', booking);
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ clinician_name: top.full_name, slot_start: booking.slot_start });
    expect(await active()).toBe(before + 1);
    const again = await post('/appointments', booking);
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe('slot_unavailable');
    const slots = (await get(`/clinicians/${top.clinician_id}/slots`)).json().slots;
    expect(slots.map((s: { start: string }) => s.start)).not.toContain(booking.slot_start);
  });

  it('allows one appointment per match', async () => {
    const body = await doMatch();
    const { clinician_id, openings } = body.results[0]!;
    const book = (slot_start: string) => post('/appointments', { match_id: body.match_id, clinician_id, slot_start });
    expect((await book(openings[0]!.start)).statusCode).toBe(201);
    const second = await book(openings.at(-1)!.start);
    expect(second.statusCode).toBe(409);
    expect(second.json().error).toBe('already_booked');
  });

  it('says so when the clinician fills up between match and booking', async () => {
    // c05 starts one patient short of a full caseload.
    const [c05] = (await get('/clinicians')).json().clinicians.filter((c: { id: string }) => c.id === 'c05');
    const search = {
      state: c05.licensed_states[0], language: c05.languages[0], insurance_provider: c05.insurance_accepted[0],
      appointment_type: c05.appointment_types[0], clinical_needs: [],
    };
    const [first, second] = [await doMatch(search), await doMatch(search)];
    const book = (m: MatchResponse, i: number) => {
      const openings = m.results.find((r) => r.clinician_id === 'c05')!.openings;
      return post('/appointments', { match_id: m.match_id, clinician_id: 'c05', slot_start: openings.at(i)!.start });
    };
    expect((await book(first, 0)).statusCode).toBe(201);
    const full = await book(second, -1);
    expect(full.statusCode).toBe(409);
    expect(full.json().error).toBe('clinician_full');
  });

  it('rejects a session that overlaps one already booked', async () => {
    const [first, second] = [await doMatch(), await doMatch()];
    const { clinician_id, openings } = first.results[0]!;
    expect(clinician_id).toBe('c01'); // 50-minute sessions offered every 30 minutes
    const start = openings[0]!.start;
    const halfHourLater = new Date(Date.parse(start) + 30 * 60_000).toISOString();
    expect((await post('/appointments', { match_id: first.match_id, clinician_id, slot_start: start })).statusCode).toBe(201);
    const overlap = await post('/appointments', { match_id: second.match_id, clinician_id, slot_start: halfHourLater });
    expect(overlap.statusCode).toBe(409);
    const slots = (await get(`/clinicians/${clinician_id}/slots`)).json().slots.map((s: { start: string }) => s.start);
    expect(slots).not.toContain(halfHourLater);
  });

  it('rejects bookings outside the match or with bad input', async () => {
    const body = await doMatch();
    const slot_start = body.results[0]!.openings[0]!.start;
    expect((await post('/appointments', { match_id: 'nope', clinician_id: 'c01', slot_start })).statusCode).toBe(404);
    expect((await post('/appointments', { match_id: body.match_id, clinician_id: 'c23', slot_start })).statusCode).toBe(404);
    const bad = await post('/appointments', { match_id: body.match_id, clinician_id: 'c01', slot_start: 'soon' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().fields).toHaveProperty('slot_start');
    const id = body.results[0]!.clinician_id;
    expect((await post('/appointments', { match_id: body.match_id, clinician_id: id, slot_start: '2020-01-01T00:00:00Z' })).statusCode).toBe(409);
  });

  it('applies the switch policy', async () => {
    const res = await post('/api/switch', { clinician_id: 'c01', feedback: [{ rating: 2, reason: 'fit' }] });
    expect(res.json()).toMatchObject({ decision: 'try_second_session', needs_care_navigation: false });
    const bad = await post('/switch', { clinician_id: 'c01', feedback: [{ rating: 9 }] });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().fields).toHaveProperty('feedback.rating');
    expect((await post('/switch', { clinician_id: 'zzz', feedback: [] })).statusCode).toBe(404);
  });

  it('serves ops config, summaries, audits and load', async () => {
    const config = (await get('/ops/config')).json();
    expect(config.weights).toEqual(weights);
    expect(config.rules.map((r: { id: string }) => r.id)).toEqual([
      'medication_ignores_needs', 'urgent_boosts_availability', 'urgent_without_opening_cap', 'specialty_mismatch_cap', 'clinical_fit_first', 'in_network_first', 'perinatal_certified_boost',
    ]);
    const body = await doMatch();
    const [summary] = (await get('/api/ops/matches')).json();
    expect(summary).toMatchObject({ match_id: body.match_id, state: 'TX', top_score: body.results[0]!.score });
    expect((await get('/ops/matches/nope')).statusCode).toBe(404);
    expect((await get('/ops/load')).json().clinicians).toHaveLength(36);
  });

  it('simulates without side effects', async () => {
    const loadBefore = (await get('/ops/load')).body;
    const res = await post('/api/ops/simulate', {
      request: request({ urgency_level: 'immediate' }),
      weights: { ...weights, insurance: 100 },
      schedule_outage: true,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.schedule_status).toBe('unavailable');
    expect(body.effective_weights.availability).toBe(0);
    expect(body.baseline.length).toBe(body.simulated.length);
    expect(body.baseline[0].factors).toHaveLength(5);
    expect((await get('/ops/matches')).json()).toEqual([]);
    expect((await get('/ops/load')).body).toBe(loadBefore);
  });

  it('validates simulation weights', async () => {
    const zero = { availability: 0, insurance: 0, specialty: 0, load: 0, time_fit: 0 };
    for (const [w, key] of [[zero, 'weights'], [{ ...weights, load: 101 }, 'weights.load'], [{ ...weights, load: -1 }, 'weights.load']] as const) {
      const res = await post('/ops/simulate', { request: request(), weights: w, schedule_outage: false });
      expect(res.statusCode).toBe(400);
      expect(res.json().fields).toHaveProperty([key]);
    }
  });

  it('answers unknown paths with a JSON 404', async () => {
    for (const url of ['/api/nope', '/nope', '/api/ops']) {
      const res = await get(url);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: 'not_found' });
    }
  });
});

describe('web app hosting', () => {
  let dir: string;
  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'luna-web-'));
    writeFileSync(join(dir, 'index.html'), '<title>web</title>');
    await app.close();
    app = start({ webDir: dir });
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const page = (url: string) => app.inject({ method: 'GET', url, headers: { accept: 'text/html,*/*' } });

  it('serves the page for web routes without shadowing the API', async () => {
    for (const url of ['/', '/ops', '/switch', '/anything/deep']) {
      const res = await page(url);
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain('<title>web</title>');
    }
    expect((await page('/ops/config')).json()).toHaveProperty('weights');
    expect((await page('/api/nope')).statusCode).toBe(404);
    expect((await get('/ops')).statusCode).toBe(404);
  });

  it('starts when the build folder is missing', async () => {
    await app.close();
    app = start({ webDir: join(dir, 'missing') });
    expect((await get('/health')).statusCode).toBe(200);
    expect((await page('/ops')).statusCode).toBe(404);
  });
});

describe('privacy', () => {
  it('sends security headers and never caches answers', async () => {
    const res = await post('/api/match', request());
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('logs no IP address, ids or answers', async () => {
    const lines: string[] = [];
    const logged = start({ logger: { ...privateLogger, stream: { write: (line: string) => void lines.push(line) } } });
    const { match_id } = (
      await logged.inject({ method: 'POST', url: '/api/match', payload: request(), remoteAddress: '203.0.113.9' })
    ).json<MatchResponse>();
    await logged.inject({ method: 'GET', url: `/api/match/explain?match_id=${match_id}`, remoteAddress: '203.0.113.9' });
    await logged.close();
    const text = lines.join('');
    expect(text).toContain('/api/match/explain');
    for (const secret of ['203.0.113.9', match_id, 'trauma', 'aetna']) expect(text).not.toContain(secret);
  });
});

describe('DELETE /appointments/:id', () => {
  it('frees the time and the caseload so the patient can choose again', async () => {
    const match = await doMatch();
    const top = match.results[0]!;
    const load = async () =>
      get('/api/ops/load').then(
        (r) => r.json<{ clinicians: ClinicianLoadRow[] }>().clinicians.find((c) => c.clinician_id === top.clinician_id)!.active_patients,
      );
    const start = await load();
    const book = () =>
      post('/api/appointments', { match_id: match.match_id, clinician_id: top.clinician_id, slot_start: top.openings[0]!.start });
    const { confirmation_id } = (await book()).json<{ confirmation_id: string }>();
    expect(await load()).toBe(start + 1);
    const cancel = () => app.inject({ method: 'DELETE', url: `/api/appointments/${confirmation_id}` });
    expect((await cancel()).statusCode).toBe(200);
    expect(await load()).toBe(start);
    expect((await cancel()).statusCode).toBe(404);
    expect((await book()).statusCode).toBe(201);
  });
});
