import { describe, expect, it } from 'vitest';
import { buildNotices, explainTopMatch, toMatchedClinician } from '../engine/explanation.ts';
import { toScoredCandidate } from '../engine/match.ts';
import { clinician, ids, inHours, match, NOW, request } from './fixtures.ts';

const total = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

describe('hard constraints', () => {
  const ok = { clinician: clinician('ok') };
  it.each([
    ['not licensed in the state', { clinician: clinician('x', { licensed_states: ['FL'] }) }],
    ['does not offer the appointment type', { clinician: clinician('x', { appointment_types: ['medication'] }) }],
    ['is not accepting new patients', { clinician: clinician('x', { accepting_new_patients: false }) }],
    ['is at capacity', { clinician: clinician('x'), load: { active_patients: 20, capacity: 20 } }],
  ])('excludes a clinician who %s', (_name, excluded) => {
    expect(ids(match([ok, excluded]))).toEqual(['ok']);
  });

  it('never relaxes the state', () => {
    const result = match([{ clinician: clinician('fl', { licensed_states: ['FL'] }) }], request({ gender_preference: 'male', language: 'spanish' }));
    expect(result.ranked).toEqual([]);
    expect(result.relaxed).toEqual([]);
    expect(result.relaxation_options).toEqual([]);
    expect(buildNotices(result)[0]).toContain('could not find a clinician');
  });

  it('lists each step in the funnel with the remaining count', () => {
    const result = match([ok, { clinician: clinician('fl', { licensed_states: ['FL'] }) }]);
    expect(result.funnel).toEqual([
      { step: 'All clinicians', remaining: 2 },
      { step: 'Licensed in Texas', remaining: 1 },
      { step: 'Offers therapy', remaining: 1 },
      { step: 'Accepting new patients', remaining: 1 },
      { step: 'Has room for a new patient', remaining: 1 },
      { step: 'Speaks English', remaining: 1 },
    ]);
  });
});

describe('excluded clinicians', () => {
  it('never returns someone the patient excluded, even when nobody else is left', () => {
    const pool = [{ clinician: clinician('a') }, { clinician: clinician('b') }];
    expect(ids(match(pool, request({ exclude_clinician_ids: ['a'] })))).toEqual(['b']);
    const none = match(pool, request({ exclude_clinician_ids: ['a', 'b'] }));
    expect(none.ranked).toEqual([]);
    expect(none.relaxation_options).toEqual([]);
  });
});

describe('preference relaxation', () => {
  const pool = [
    { clinician: clinician('es-woman', { languages: ['english', 'spanish'] }) },
    { clinician: clinician('en-man', { gender: 'male' }) },
    { clinician: clinician('en-man-2', { gender: 'male' }) },
  ];
  const spanishMan = request({ language: 'spanish', gender_preference: 'male' });

  it('returns strict matches without offering to relax', () => {
    const result = match(pool, request({ language: 'spanish', gender_preference: 'female', allow_relaxing: ['gender', 'language'] }));
    expect(ids(result)).toEqual(['es-woman']);
    expect(result.relaxed).toEqual([]);
    expect(result.relaxation_options).toEqual([]);
  });

  it('never relaxes without consent and offers each single change with its count', () => {
    const result = match(pool, spanishMan);
    expect(result.ranked).toEqual([]);
    expect(result.relaxed).toEqual([]);
    expect(result.relaxation_options).toEqual([
      { relax: ['gender'], count: 1 },
      { relax: ['language'], count: 2 },
    ]);
    expect(buildNotices(result)[0]).toContain('choose to widen');
  });

  it('offers only language when no gender was asked for', () => {
    expect(match(pool, request({ language: 'hindi' })).relaxation_options).toEqual([{ relax: ['language'], count: 3 }]);
  });

  it('offers both together only when neither alone helps', () => {
    const result = match([pool[0]!], request({ language: 'mandarin', gender_preference: 'male' }));
    expect(result.ranked).toEqual([]);
    expect(result.relaxation_options).toEqual([{ relax: ['gender', 'language'], count: 1 }]);
  });

  it.each([
    [['gender' as const], ['es-woman']],
    [['language' as const], ['en-man', 'en-man-2']],
    [['language' as const, 'gender' as const], ['es-woman']],
  ])('relaxes only what is needed when the patient allows %s', (allow, expected) => {
    const result = match(pool, { ...spanishMan, allow_relaxing: allow });
    expect(ids(result)).toEqual(expected);
    expect(result.relaxed).toEqual(allow.length === 2 ? ['gender'] : allow);
    expect(result.relaxation_options).toEqual([]);
    expect(buildNotices(result)[0]).toContain('As you agreed');
  });

  it('words a non-binary preference correctly', () => {
    const result = match(pool, request({ gender_preference: 'non_binary', allow_relaxing: ['gender'] }));
    expect(buildNotices(result)).toEqual(['As you agreed, we included clinicians of other genders.']);
  });

  it('keeps offering when the consent given is not enough', () => {
    const result = match([pool[0]!], request({ language: 'mandarin', gender_preference: 'male', allow_relaxing: ['gender'] }));
    expect(result.ranked).toEqual([]);
    expect(result.relaxed).toEqual([]);
    expect(result.relaxation_options).toEqual([{ relax: ['gender', 'language'], count: 1 }]);
  });
});

describe('network first', () => {
  const pool = (inSlots = inHours(100), outSlots = inHours(2)) => [
    { clinician: clinician('out', { insurance_accepted: [] }), slots: outSlots, load: { active_patients: 0 } },
    { clinician: clinician('in'), slots: inSlots, load: { active_patients: 19 } },
  ];
  const availabilityOnly = { availability: 100, insurance: 1, specialty: 0, load: 0, time_fit: 0 };

  it('ranks in network above a higher scoring out of network clinician', () => {
    const result = match(pool(), request(), { weights: availabilityOnly });
    expect(ids(result)).toEqual(['in', 'out']);
    expect(result.ranked[0]!.score).toBeLessThan(result.ranked[1]!.score);
    expect(result.ranked[0]!.rules_applied).toContain('in_network_first');
  });

  it('does not apply to self pay', () => {
    const result = match(pool(), request({ insurance_provider: 'self_pay' }), { weights: availabilityOnly });
    expect(ids(result)).toEqual(['out', 'in']);
    expect(result.ranked[0]!.rules_applied).not.toContain('in_network_first');
    expect(buildNotices(result)).toEqual([]);
  });

  it('says when there is a sooner option outside the network', () => {
    const notice = expect.stringContaining('sooner opening');
    expect(buildNotices(match(pool()))).toContainEqual(notice);
    expect(buildNotices(match(pool(inHours(5))))).not.toContainEqual(notice);
    expect(buildNotices(match(pool(inHours(100), inHours(90))))).not.toContainEqual(notice);
  });
});

describe('clinical fit first', () => {
  const pool = [
    { clinician: clinician('in_no_fit', { specialties: ['adhd'] }), slots: inHours(1) },
    { clinician: clinician('out_fit', { insurance_accepted: [], specialties: ['trauma'] }), slots: inHours(60) },
  ];

  it('ranks an out of network specialist above an in network clinician who covers no need', () => {
    const result = match(pool, request({ clinical_needs: ['trauma'] }));
    expect(ids(result)).toEqual(['out_fit', 'in_no_fit']);
    expect(result.ranked.map((r) => r.covers_needs)).toEqual([true, false]);
    expect(result.ranked[0]!.rules_applied).toContain('clinical_fit_first');
  });

  it('warns when nobody covers the needs', () => {
    const notices = buildNotices(match([pool[0]!], request({ clinical_needs: ['trauma'] })));
    expect(notices).toContainEqual(expect.stringContaining('None of these clinicians list the help'));
  });

  it('does not apply without needs or for medication', () => {
    expect(ids(match(pool, request({ clinical_needs: [] })))).toEqual(['in_no_fit', 'out_fit']);
  });
});

describe('weights', () => {
  const pool = [{ clinician: clinician('a') }];
  const cases = [
    { name: 'all factors', req: {}, live: true, zero: [] },
    { name: 'no needs', req: { clinical_needs: [] }, live: true, zero: ['specialty'] },
    { name: 'medication', req: { appointment_type: 'medication' as const }, live: true, zero: ['specialty'] },
    { name: 'self pay', req: { insurance_provider: 'self_pay' }, live: true, zero: ['insurance'] },
    { name: 'no preferred times', req: { preferred_time_slots: [] }, live: true, zero: ['time_fit'] },
    { name: 'outage', req: {}, live: false, zero: ['availability', 'time_fit'] },
    { name: 'everything off', req: { insurance_provider: 'self_pay', clinical_needs: [] }, live: false, zero: ['availability', 'insurance', 'specialty', 'time_fit'] },
  ];
  it.each(cases)('sum to 100 with $name', ({ req, live, zero }) => {
    const both = clinician('a', { appointment_types: ['therapy', 'medication'] });
    const result = match([{ clinician: both }], request({ preferred_time_slots: ['morning'], ...req }), live ? {} : { slots: null });
    const expected = 'preferred_time_slots' in req ? [...zero] : zero;
    expect(total(result.weights)).toBeCloseTo(100);
    for (const [factor, weight] of Object.entries(result.weights)) {
      if (expected.includes(factor)) expect(weight).toBe(0);
      else expect(weight).toBeGreaterThan(0);
    }
  });

  it('boosts availability by 1.5 before rescaling when urgent', () => {
    const w = match(pool, request({ urgency_level: 'immediate', preferred_time_slots: ['morning'] })).weights;
    expect(w.availability / w.insurance).toBeCloseTo((30 * 1.5) / 25);
  });
});

describe('ranking', () => {
  it('lets urgency change the order', () => {
    const pool = [
      { clinician: clinician('soon'), slots: inHours(20) },
      { clinician: clinician('specialist', { specialties: ['anxiety', 'trauma'] }), slots: inHours(100) },
    ];
    const needs = ['anxiety', 'trauma', 'grief'];
    expect(ids(match(pool, request({ clinical_needs: needs }), { weights: { availability: 11, insurance: 25, specialty: 20, load: 15, time_fit: 10 } }))).toEqual(['specialist', 'soon']);
    expect(ids(match(pool, request({ clinical_needs: needs, urgency_level: 'immediate' }), { weights: { availability: 11, insurance: 25, specialty: 20, load: 15, time_fit: 10 } }))).toEqual(['soon', 'specialist']);
  });

  it('lets insurance change the order', () => {
    const pool = [
      { clinician: clinician('aetna') },
      { clinician: clinician('cigna', { insurance_accepted: ['cigna'] }) },
    ];
    expect(ids(match(pool))).toEqual(['aetna', 'cigna']);
    expect(ids(match(pool, request({ insurance_provider: 'cigna' })))).toEqual(['cigna', 'aetna']);
  });

  it('lets load balancing change the order', () => {
    const pool = (a: number, b: number) => [
      { clinician: clinician('a'), load: { active_patients: a } },
      { clinician: clinician('b'), load: { active_patients: b } },
    ];
    expect(ids(match(pool(4, 18)))).toEqual(['a', 'b']);
    expect(ids(match(pool(18, 4)))).toEqual(['b', 'a']);
  });

  it('counts recent exposure against a clinician', () => {
    const result = match([{ clinician: clinician('a'), load: { match_count: 20 } }, { clinician: clinician('b') }]);
    expect(ids(result)).toEqual(['b', 'a']);
  });

  it('gives PMH-C clinicians a boost for perinatal therapy', () => {
    const pool = [
      { clinician: clinician('a', { specialties: ['perinatal'] }) },
      { clinician: clinician('b', { specialties: ['perinatal'], certifications: ['PMH-C'] }) },
    ];
    const result = match(pool, request({ clinical_needs: ['perinatal'] }));
    expect(ids(result)).toEqual(['b', 'a']);
    expect(result.ranked[0]!.score - result.ranked[1]!.score).toBe(5);
    expect(result.ranked[0]!.rules_applied).toContain('perinatal_certified_boost');
    const medication = match(
      [{ clinician: clinician('b', { appointment_types: ['medication'], certifications: ['PMH-C'] }) }],
      request({ appointment_type: 'medication', clinical_needs: ['perinatal'] }),
    );
    expect(medication.ranked[0]!.rules_applied).toEqual(['medication_ignores_needs', 'in_network_first']);
  });

  it('ranks a specialist with a later opening above a sooner clinician who covers none of the needs', () => {
    const pool = [
      { clinician: clinician('soon', { specialties: ['adhd'] }), slots: inHours(0.5) },
      { clinician: clinician('specialist', { specialties: ['trauma'] }), slots: inHours(120) },
    ];
    const result = match(pool, request({ clinical_needs: ['trauma'] }));
    expect(ids(result)).toEqual(['specialist', 'soon']);
    expect(result.ranked[1]!.score).toBe(50);
    expect(result.ranked[1]!.rules_applied).toContain('specialty_mismatch_cap');
  });

  it('caps urgent matches with no opening within 72 hours', () => {
    const pool = [{ clinician: clinician('late'), slots: inHours(100) }];
    expect(match(pool).ranked[0]!.score).toBeGreaterThan(50);
    const urgent = match(pool, request({ urgency_level: 'immediate' })).ranked[0]!;
    expect(urgent.score).toBe(50);
    expect(urgent.available).toBe(false);
    expect(urgent.rules_applied).toContain('urgent_without_opening_cap');
  });

  it('breaks score ties by load, then earlier opening, then id', () => {
    const none = { availability: 0, insurance: 100, specialty: 0, load: 0, time_fit: 0 };
    const pool = [
      { clinician: clinician('d'), slots: inHours(9) },
      { clinician: clinician('c'), slots: inHours(9) },
      { clinician: clinician('b'), slots: inHours(3) },
      { clinician: clinician('a'), slots: inHours(1), load: { active_patients: 15 } },
    ];
    expect(ids(match(pool, request(), { weights: none }))).toEqual(['b', 'c', 'd', 'a']);
  });

  it('ignores clinical needs for medication', () => {
    const meds = { appointment_types: ['medication' as const] };
    const pool = [
      { clinician: clinician('a', { ...meds, specialties: [] }) },
      { clinician: clinician('b', { ...meds, specialties: ['ocd'] }) },
    ];
    const result = match(pool, request({ appointment_type: 'medication', clinical_needs: ['ocd'] }));
    expect(result.request.clinical_needs).toEqual([]);
    expect(result.ranked[0]!.score).toBe(result.ranked[1]!.score);
    expect(result.ranked[0]!.matched_needs).toEqual([]);
  });

  it('still returns results when the schedule is unavailable', () => {
    const result = match([{ clinician: clinician('a') }], request({ urgency_level: 'immediate' }), { slots: null });
    const shown = toMatchedClinician(result, result.ranked[0]!, NOW);
    expect(result.schedule_status).toBe('unavailable');
    expect(shown).toMatchObject({ available: false, openings: [], next_opening: null });
    expect(shown.score).toBeGreaterThan(50);
    expect(shown.explanation).toBe('Licensed in Texas, speaks English, accepts Aetna, and focuses on anxiety.');
    expect(result.ranked[0]!.rules_applied).toEqual(['clinical_fit_first', 'in_network_first']);
    expect(buildNotices(result)).toContain('We cannot confirm appointment times right now.');
  });
});

describe('patient text', () => {
  it('describes the match in plain words in the patient time zone', () => {
    const pool = [{ clinician: clinician('a', { languages: ['english', 'spanish'] }), slots: inHours(6.5) }];
    const result = match(pool, request({ language: 'spanish', clinical_needs: [], preferred_time_slots: ['evening', 'afternoon'] }));
    const shown = toMatchedClinician(result, result.ranked[0]!, NOW);
    expect(shown.explanation).toBe('Licensed in Texas, speaks Spanish, accepts Aetna, and has an opening today at 4:30 PM.');
    expect(shown.overlapping_attributes).toEqual([
      'Licensed in Texas', 'Speaks Spanish', 'Accepts Aetna', 'Afternoon openings', 'Available within 72 hours',
    ]);
  });

  it('offers the soonest opening plus preferred ones, in time order, at most six', () => {
    const pool = [{ clinician: clinician('a'), slots: inHours(1, 2, 3, 4, 5, 6, 8, 9) }];
    const result = match(pool, request({ preferred_time_slots: ['evening'] }));
    const openings = toMatchedClinician(result, result.ranked[0]!, NOW).openings;
    expect(openings).toEqual(inHours(1, 2, 3, 4, 8, 9));
    expect(result.ranked[0]!.next_opening).toBe(inHours(1)[0]!.start);
  });

  it('adds an out of network notice only when nobody is in network', () => {
    const pool = [{ clinician: clinician('a') }];
    expect(buildNotices(match(pool, request({ insurance_provider: 'cigna' })))[0]).toContain('in network with Cigna');
    expect(buildNotices(match(pool, request({ insurance_provider: 'self_pay' })))).toEqual([]);
  });

  it('explains the top match and says what did not line up', () => {
    const req = request({ language: 'spanish', insurance_provider: 'cigna', clinical_needs: ['anxiety', 'grief'], allow_relaxing: ['language'] });
    const top = clinician('a');
    const result = match([{ clinician: top, slots: inHours(100) }], req);
    const text = explainTopMatch(
      {
        match_id: 'm', created_at: NOW.toISOString(), engine_version: '1', request: result.request,
        weights: result.weights, funnel: result.funnel, relaxed: result.relaxed,
        schedule_status: 'live', candidates: result.ranked.map(toScoredCandidate), duration_ms: 1,
      },
      top,
    );
    expect(text).toContain('would not be in Spanish');
    expect(text).toContain('not in network with Cigna');
    expect(text).toContain('grief and loss is not among');
    expect(text).toContain('no opening in the next 72 hours');
    const sentences = text.split(/(?<=\.) /);
    expect(sentences.length).toBeGreaterThanOrEqual(2);
    expect(sentences.length).toBeLessThanOrEqual(4);
    expect(text).not.toMatch(/weight|load|capacity|—/i);
  });
});
