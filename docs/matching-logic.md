# Matching logic

Code: `server/engine/`. Every number: `server/config.ts`. Engine version: 1.0.0.

## Strategy in layers

```mermaid
flowchart TD
  A[All clinicians] --> B[Hard constraints, never relaxed]
  B --> C[Preferences: language and gender]
  C -->|no one left| F[Offer to widen, only with consent]
  F --> D
  C --> D[Weighted score 0 to 100]
  D --> E[Override rules: boosts and caps]
  E --> G[Sort: clinical fit, then in network, then score]
  G --> H[Top 10 to the patient, full list to the audit]
```

1. **Hard constraints:** licensed in the patient's state, offers the appointment type, accepting new patients, active patients below capacity.
2. **Preferences:** preferred language and, if given, gender.
3. **Score** what remains.
4. **Rules** adjust weights or totals.
5. **Sort** and return.

## Formula

```text
score = round( cap( min(100, sum(raw_i * weight_i) + perinatal_bonus) ) )
```

`raw_i` is 0 to 1. Effective weights sum to 100. The one exception is a simulator run that leaves no usable factor, such as availability alone during an outage: every weight is 0.

| Factor | Base weight | Raw value | Why this weight |
|---|---|---|---|
| availability | 30 | By hours to next opening: up to 1 h = 1.0, 24 h = 0.9, 72 h = 0.7, 168 h = 0.35, later = 0.1, none = 0 | The brief marks it high priority; waiting is a likely reason to give up |
| insurance | 25 | 1 if in network, else 0 | High priority in the brief; affects what the patient pays |
| specialty | 20 | Matched needs divided by requested needs | Clinical fit, backed by a cap so speed cannot override it |
| load | 15 | `1 - (0.7 * active/capacity + 0.3 * min(1, recent_exposure/20))` | Medium priority in the brief; spreads new patients without outranking fit |
| time_fit | 10 | Share of preferred windows with an opening in the next 7 days | Useful, but the patient still sees the actual times |

These weights are a starting hypothesis, not a fitted result.

`recent_exposure` is the number of times a clinician appeared in the top 3 in the last 24 hours, counted once per visit (by `session_id`, which the web app always sends; an API call without it counts each time) so that refining a search does not penalise anyone. Capacity (70%) counts more than exposure (30%): a full caseload is a harder fact than recent visibility.

Time windows use the main time zone of the patient's state: mornings before 12:00, afternoons 12:00 to 17:00, evenings from 17:00, weekends any time on Saturday or Sunday.

**Factors that do not apply** get weight 0 and the rest are rescaled to 100: specialty (medication, or no needs chosen), insurance (self-pay), time fit (no window chosen, or schedule outage), availability (schedule outage).

## Override rules

| Rule id | Effect |
|---|---|
| `medication_ignores_needs` | Needs are dropped from scoring and from the audit record |
| `urgent_boosts_availability` | Immediate urgency: availability weight x1.5 before rescaling |
| `urgent_without_opening_cap` | Immediate, live schedule, no opening within 72 h: score capped at 50 |
| `specialty_mismatch_cap` | Therapy with needs, none covered: score capped at 50 |
| `perinatal_certified_boost` | Therapy with perinatal need, clinician holds PMH-C (perinatal mental health certification): +5, max 100 |
| `clinical_fit_first` | Therapy with needs: clinicians who cover at least one need rank above those who cover none |
| `in_network_first` | When insurance applies, in-network clinicians rank above out-of-network ones with the same clinical fit |

The boost is added before the caps, and the result is rounded last.

## Worked example

Real run at 14:09 UTC (08:09 in Texas) on 31 December 2026. Request: Texas, Spanish, Aetna, therapy, needs trauma and anxiety, evenings, immediate.

Eligibility funnel:

| Step | Remaining |
|---|---|
| All clinicians | 36 |
| Licensed in Texas | 10 |
| Offers therapy | 7 |
| Accepting new patients | 7 |
| Has room for a new patient | 7 |
| Speaks Spanish | 4 |

Weights: immediate urgency raises availability from 30 to 45, so the total is 115. Rescaled: availability 39.13, insurance 21.74, specialty 17.39, load 13.04, time fit 8.70.

Paola Jiménez, step by step:

| Factor | Facts | Raw | Weight | Points |
|---|---|---|---|---|
| availability | Next opening in 0.8 h | 1.00 | 39.13 | 39.13 |
| insurance | In network with Aetna | 1.00 | 21.74 | 21.74 |
| specialty | 1 of 2 needs (anxiety) | 0.50 | 17.39 | 8.70 |
| load | 27 of 30 patients; 12 recent appearances: `1 - (0.7*0.9 + 0.3*0.6)` | 0.19 | 13.04 | 2.48 |
| time_fit | No evening openings in 7 days | 0.00 | 8.70 | 0.00 |
| **Total** | | | | **72.04, shown as 72** |

The whole result:

| Rank | Clinician | Availability | Insurance | Specialty | Load | Time fit | Score |
|---|---|---|---|---|---|---|---|
| 1 | Mariana Solís | 39.13 | 21.74 | 17.39 | 8.20 | 8.70 | 95 |
| 2 | River Sandoval | 35.22 | 21.74 | 8.70 | 9.11 | 8.70 | 83 |
| 3 | Paola Jiménez | 39.13 | 21.74 | 8.70 | 2.48 | 0 | 72 |
| 4 | Marcus Bell (out of network) | 27.39 | 0 | 8.70 | 10.49 | 0 | 47 |

Paola has an earlier opening than River but ranks below: she is near capacity and has no evening times.

## Ranking and tie-breaks

1. Covers at least one requested need before covers none (therapy with needs).
2. In network before out of network (not for self-pay).
3. Higher rounded score.
4. Lower load value.
5. Earlier next opening.
6. Clinician id, so the order is stable.

## Fallbacks

| Situation | Behaviour |
|---|---|
| No one meets language and gender | Empty list plus `relaxation_options` with counts. Gender alone and language alone are offered first; both together only if neither alone helps |
| Patient consents (`allow_relaxing`) | Strict first, then gender, then language, then both, using only what was allowed. Recorded in `relaxed` with a notice |
| No option would help | `care_navigation: true`, no options |
| No shown result is in network | Notice with self-pay wording |
| Only an out-of-network clinician has an opening within 72 h | Notice that a sooner option exists at self-pay cost |
| Schedule source fails | Ranking continues without availability and time fit; notice shown |

The state licence, appointment type, accepting status and capacity are never relaxed.

## Medication handling

When `appointment_type` is `medication`, the form hides clinical needs, the server empties them before anything else runs, the specialty weight is 0, the specialty cap and perinatal boost do not apply, and the audit stores an empty list. A consequence: medication ranking does not consider the prescriber's focus areas.

## Data schemas

Full types: `shared/types.ts`.

**Patient request**

| Field | Type |
|---|---|
| state | one of 11 state codes |
| language | english, spanish, portuguese, mandarin, hindi |
| gender_preference | female, male, non_binary, or empty |
| insurance_provider | one of 8 insurers, or self_pay |
| appointment_type | therapy, medication |
| clinical_needs | list from 11 needs |
| preferred_time_slots | list of morning, afternoon, evening, weekend |
| urgency_level | immediate, flexible |
| allow_relaxing | optional list of gender, language |

**Clinician:** id, full_name, credentials, gender, bio, licensed_states[], languages[], insurance_accepted[], appointment_types[], specialties[], certifications[], accepting_new_patients.

**Load** (never sent to patient routes): clinician_id, active_patients, capacity, match_count (top 3 appearances in 24 h).

**Audit:** match_id, created_at, engine_version, request, weights, funnel[{step, remaining}], relaxed[], schedule_status, candidates[{clinician_id, full_name, rank, score, factors[{factor, raw, weight, points, detail}], rules_applied[]}], duration_ms.

**Storage (SQLite):** `clinicians(id, data)`, `clinician_load(clinician_id, active_patients, capacity)`, `match_exposure(clinician_id, shown_at, session_id)`, `match_audit(match_id, created_at, data)` and `switch_audit(created_at, clinician_id, data)`, both with triggers that reject update and delete, `appointments(confirmation_id, match_id, clinician_id, slot_start, duration_minutes)` with a unique clinician and slot.

## Switch policy

Feedback is one entry per completed session (rating 1 to 5, optional reason). Rows are checked in this order; the first that applies wins.

| Condition | Decision | Care navigation flag |
|---|---|---|
| No feedback | feedback_required | No |
| Any session marked felt_unsafe | care_navigation, no second session asked | Yes |
| Latest rating 4 or 5 | continue | No |
| Two or more sessions rated 2 or lower | approved | No |
| Three or more sessions, otherwise | care_navigation | Yes |
| Anything else | try_second_session | No |

## Known limitations of the scoring

- Weights and thresholds are judgement calls, not validated against outcomes.
- Specialty is a list overlap. All needs count the same, with no depth, modality or severity.
- Covering one of several needs counts as clinical fit, so a partial match in network still ranks above a full match outside it.
- Network grouping outranks score, so a much better fit can sit in the second group.
- Availability uses tiers, so 23 and 25 hours score differently while 25 and 71 score the same.
- Exposure is counted once per visit, not per patient: someone who comes back later counts again. Every search still adds an audit row.
- Scores are relative to the factors that apply, so they are not comparable across different requests.
- Ranking does not use outcomes, cultural fit, or deeper compatibility such as trauma-informed or LGBTQ+ affirming care.
