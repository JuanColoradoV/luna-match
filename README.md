<img src="docs/images/logo.svg" alt="" width="72" height="72">

# LunaMatch

A clinician matching engine for women's mental health care, built for the LunaJoy product challenge.
It takes a patient's intake answers, returns a ranked list with a score and plain-language reasons, and records how each ranking was reached.
All clinicians and schedules are fictional. Please do not enter real health information.

This is a prototype by a candidate, not a LunaJoy service. It is not HIPAA compliant, does not provide care, and must not be used with real patients. See [HIPAA readiness](docs/hipaa-readiness.md).

**Live demo:** https://luna-match.onrender.com

The free host sleeps after 15 minutes without traffic. A scheduled GitHub Action visits it to keep it awake, but if it is asleep the first visit takes about a minute.

![Ranked matches with scores and reasons](docs/images/results.png)

## Three-minute tour

Scores and appointment times are computed against the current clock, so numbers change during the day. The behaviour below does not.

Every patient page is also in Spanish: choose **Español** in the header.

**1. Urgent therapy in Spanish (about 1 minute).** Three short steps ask for:

| Question | Answer |
|---|---|
| What kind of care | Therapy |
| What would you like help with | Trauma, Anxiety |
| State | Texas |
| Insurance | Aetna |
| Language | Spanish |
| Clinician gender | No preference |
| When | Evenings |
| How soon | As soon as possible |

Select **Show my matches**. Expect four clinicians: Mariana Solís as the recommendation, two other options in network, and Marcus Bell under "Outside your network". Open **More about Mariana** for the full reasons, or **See times** on any other clinician.

**2. Medication hides clinical needs (20 seconds).** Select **Change answers** and choose **Medication**. The needs question disappears and needs play no part in the ranking. Select **Update matches**.

**3. Consent before relaxing a preference (30 seconds).** Use **Change answers** again: Therapy, state **Alaska**, language **English**, clinician gender **Man**. No available clinician matches every preference, so no one is shown. Select **Include clinicians of any gender**. The results appear with a note of what you chose, and an **Undo** button.

**4. Ops view and an outage (40 seconds).** Select **For reviewers: ops view** in the footer. Open **Simulator**, keep "Postpartum therapy in Texas, urgent", and turn on **Simulate a schedule outage**. Availability and time fit drop to weight 0, the other weights are rescaled, and candidates are still ranked. This is a what-if: it changes nothing live. The **Audit log** tab shows the funnel, rules and points behind your earlier matches.

**5. Switching clinicians (30 seconds).** Open `/switch` (or book a time and follow the check-in link in the confirmation). Choose any clinician and how many sessions you had.

| Sessions entered | Result |
|---|---|
| 1 session rated 2 | Try one more session |
| 2 sessions rated 2 | You can switch clinicians |
| Any session with "I felt unsafe or disrespected" | You can change clinicians now, and that clinician is left out of the next search |

## Setup

Requires Node 22.12 or later (22 or 24 LTS).

```bash
npm ci
npm run dev        # API on http://localhost:3001, web on http://localhost:5173
```

| Script | What it does |
|---|---|
| `npm run dev` | API with reload plus the Vite dev server |
| `npm test` | Vitest suite: engine, API, mock data, switch policy, time zones |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Builds the web app and bundles the server into `dist/` |
| `npm start` | Serves the built app and API (`PORT`, default 3001) |

`SCHEDULE_API_URL` replaces the dummy scheduling API with another server. `DATABASE_PATH` sets a SQLite file. Without it the database lives in memory and resets on restart, which is how the free demo runs. `render.yaml` describes the deployment.

## API

Every route is served at the root and under `/api`.

| Method and path | Purpose |
|---|---|
| `GET /health` | Health check |
| `POST /match` | Ranked, patient-safe results |
| `GET /match/explain?match_id=` | Natural-language explanation of the top match (latest match if omitted) |
| `GET /clinicians` | Mock clinicians. Filters: `state`, `language`, `gender`, `specialty`, `appointment_type` |
| `GET /clinicians/:id/slots` | Open times |
| `POST /appointments` | Book a time from a match |
| `DELETE /appointments/:id` | Cancel a booking and free the time |
| `POST /switch` | Switch decision from session feedback |
| `GET /ops/config` | Base weights and override rules |
| `GET /ops/matches`, `GET /ops/matches/:id` | Latest 50 audits, one full audit |
| `GET /ops/load` | Caseload and recent exposure |
| `POST /ops/simulate` | What-if with other weights or a schedule outage |

The `/ops` routes have no authentication in this demo. See [known limits](docs/architecture.md#known-limits).

### Match

```bash
curl -s -X POST http://localhost:3001/api/match \
  -H 'content-type: application/json' \
  -d '{"state":"TX","language":"spanish","insurance_provider":"aetna",
       "appointment_type":"therapy","clinical_needs":["trauma","anxiety"],
       "preferred_time_slots":["evening"],"urgency_level":"immediate"}'
```

Trimmed response from a run at 08:09 Texas time on 31 December 2026 (first of four results, two of its openings; `bio`, `covers_needs` and `matched_times` omitted):

```json
{
  "match_id": "m_15358391-d89a-41b2-a9ab-e052bce42012",
  "timezone": "America/Chicago",
  "results": [
    {
      "rank": 1,
      "clinician_id": "c01",
      "full_name": "Mariana Solís",
      "credentials": "LCSW",
      "gender": "female",
      "languages": ["english", "spanish"],
      "specialties": ["anxiety", "depression", "trauma", "perinatal"],
      "score": 95,
      "explanation": "Licensed in Texas, speaks Spanish, accepts Aetna, focuses on trauma and anxiety, and has an opening today at 8:30 AM.",
      "available": true,
      "in_network": true,
      "next_opening": "2026-12-31T14:30:00.000Z",
      "openings": [
        { "start": "2026-12-31T14:30:00.000Z", "duration_minutes": 50 },
        { "start": "2026-12-31T23:00:00.000Z", "duration_minutes": 50 }
      ],
      "overlapping_attributes": [
        "Licensed in Texas", "Speaks Spanish", "Accepts Aetna",
        "Specializes in trauma", "Specializes in anxiety",
        "Evening openings", "Available within 72 hours"
      ]
    }
  ],
  "relaxed": [],
  "relaxation_options": [],
  "schedule_status": "live",
  "notices": [],
  "care_navigation": false
}
```

`openings` always includes `next_opening`, then fills up with preferred time windows, in time order.

### Explain

```bash
curl -s http://localhost:3001/api/match/explain
```

```json
{
  "match_id": "m_15358391-d89a-41b2-a9ab-e052bce42012",
  "clinician_id": "c01",
  "explanation": "Mariana Solís is your closest match: licensed in Texas, speaks Spanish, and accepts Aetna. Mariana also focuses on trauma and anxiety, and could see you within a day of your search. Everything you asked for lines up."
}
```

### Clinicians

```bash
curl -s 'http://localhost:3001/api/clinicians?state=TX&language=spanish&specialty=trauma'
```

```json
{
  "clinicians": [
    {
      "id": "c01",
      "full_name": "Mariana Solís",
      "credentials": "LCSW",
      "gender": "female",
      "licensed_states": ["TX", "FL"],
      "languages": ["english", "spanish"],
      "insurance_accepted": ["aetna", "bcbs", "unitedhealthcare", "medicaid"],
      "appointment_types": ["therapy"],
      "specialties": ["anxiety", "depression", "trauma", "perinatal"],
      "certifications": ["PMH-C"],
      "accepting_new_patients": true
    }
  ]
}
```

(`bio` omitted.)

### Book

Use a `match_id` and a `slot_start` returned by your own match.

```bash
curl -s -X POST http://localhost:3001/api/appointments \
  -H 'content-type: application/json' \
  -d '{"match_id":"<match_id>","clinician_id":"c01","slot_start":"<start from openings>"}'
```

```json
{ "confirmation_id": "LM-422EACA7", "clinician_id": "c01", "clinician_name": "Mariana Solís",
  "slot_start": "2026-12-31T23:00:00.000Z", "duration_minutes": 50 }
```

`DELETE /api/appointments/<confirmation_id>` cancels it and frees the time.

A taken slot returns 409 `slot_unavailable`. A second booking from the same match returns 409 `already_booked`.

### Switch

```bash
curl -s -X POST http://localhost:3001/api/switch \
  -H 'content-type: application/json' \
  -d '{"clinician_id":"c01","feedback":[{"rating":2},{"rating":1,"reason":"fit"}]}'
```

```json
{ "decision": "approved", "message": "Thank you for giving it a fair try. You can now choose a new clinician.", "needs_care_navigation": false }
```

### Invalid input

```bash
curl -s -X POST http://localhost:3001/api/match -H 'content-type: application/json' -d '{"state":"ZZ"}'
```

```json
{ "error": "invalid_request", "message": "Please check the highlighted fields.",
  "fields": { "state": "Choose a state we serve.", "language": "Choose a language from the list.",
    "insurance_provider": "Choose your insurance, or paying without insurance.",
    "appointment_type": "Choose therapy or medication.", "urgency_level": "Choose how soon you need care." } }
```

## Requirements checklist

Status: **Done**, **Mocked** (works against stand-in data), **Partial**, **Future**.

### Intake and output

| Requirement | Status | Where |
|---|---|---|
| Accept patient intake | Done | `web/src/patient/IntakeForm.tsx`, `server/validation.ts` |
| `state`, `language`, `gender_preference`, `insurance_provider`, `appointment_type`, `clinical_needs`, `preferred_time_slots`, `urgency_level` | Done | `MatchRequest` in `shared/types.ts`, values in `shared/options.ts` |
| Medication hides clinical needs | Done | Hidden in the form, ignored by the engine, empty in the audit (`server/engine/match.ts`) |
| Ranked list of best-fit clinicians (top 10) | Done | `server/engine/match.ts` |
| Full name, score, explanation, availability, overlapping attributes | Done | `server/engine/explanation.ts`. `available` means an opening within 72 hours |

### Filtering and prioritization

| Requirement | Status | Where |
|---|---|---|
| State: licensed only | Done | `server/engine/eligibility.ts`, never relaxed |
| Language | Done | Eligibility preference, relaxed only with consent |
| Gender (optional) | Done | Same as language |
| Specialty / clinical focus | Done | Scored and capped, not a hard filter (`scoring.ts`, `rules.ts`) |
| Availability windows (optional) | Partial | Mornings, afternoons, evenings, weekends are scored. No specific days or hours |
| Immediate availability, 24 to 72 hours | Done | Availability tiers in `server/config.ts` |
| Bonus: within 1 hour | Done | Highest scoring tier, and patients see "Available within the hour" |
| Insurance priority | Done | Weight plus in-network-first ordering among clinicians with the same clinical fit |
| Load balancing | Done | Caseload and recent exposure (`scoring.ts`, `store.ts`). Seed data is mocked |
| Clinical match score (optional/future) | Future | Only specialty overlap and a PMH-C boost today. No trauma-informed or LGBTQ+ affirming attributes |
| Prioritization not visible to patients | Partial | Patient responses carry no weights or load. `/ops` is a separate page, open without sign-in and linked in the footer so reviewers can find it |

### Engine

| Requirement | Status | Where |
|---|---|---|
| Weights, override rules, fallbacks | Done | `server/config.ts`, `engine/rules.ts`, `engine/eligibility.ts` |
| Real-time data sources (e.g. data lake) | Mocked | Availability is read over HTTP on every match (`HttpScheduleSource` in `server/schedule.ts`) from a dummy scheduling API (`server/scheduler-api.ts`). `SCHEDULE_API_URL` points it at another server with the same contract. No real system or data lake is connected |
| Log all match outcomes | Done | Every successful match writes an append-only audit row; bookings are stored with their `match_id`; switch decisions are logged. Rejected requests go to the server log only |
| Scalability across states, providers, complexity | Partial | Design in [architecture](docs/architecture.md#scaling). Not load tested |

### Switching clinicians (optional)

| Requirement | Status | Where |
|---|---|---|
| Feedback required before switching | Partial | `server/switching.ts` answers the question. Feedback is logged, but nothing blocks a new search |
| Encourage a second session if unclear | Done | `server/switching.ts` |
| Switch only after consistent dissatisfaction | Partial | Policy is implemented as advice, not enforced at booking |
| Alert Care Navigation (optional) | Mocked | Returns a flag and message. No notification is sent |

### Deliverables and bonus

| Requirement | Status | Where |
|---|---|---|
| Architecture overview and tech stack | Done | [docs/architecture.md](docs/architecture.md) |
| Scoring formula, strategy, schemas, reasoning | Done | [docs/matching-logic.md](docs/matching-logic.md) |
| `POST /match`, `GET /clinicians` | Done | `server/app.ts` |
| Frontend: submit preferences, view matches and scores | Done | `web/` |
| Node.js backend, React frontend | Done | Fastify and React with TypeScript |
| Mock data in JSON or SQLite | Done | `server/data/*.json` seeded into SQLite |
| `/docs` folder, structured code, README | Done | This repository |
| Live demo link | Done | Top of this page |
| 30-minute walkthrough | Prepared on request | |
| Bonus: `GET /match/explain` | Done | Deterministic text templates, not a language model |
| Bonus: React UI for intake and matching | Done | `web/` |
| Bonus: external scheduling API (dummy/mock) | Done | Separate HTTP server with its own data, `server/scheduler-api.ts`. It runs beside the app so the free demo needs one host |
| Bonus: tests | Done | `server/test/`, 111 tests at the time of writing |

## Project structure

```text
shared/      API types and option lists used by server and web
server/
  engine/    Pure matching logic: eligibility, scoring, rules, explanations, time zones
  data/      36 fictional clinicians, loads, weekly schedules
  test/      Vitest suite
  app.ts     Routes
  store.ts   SQLite: clinicians, load, audit, appointments
  schedule.ts  ScheduleSource interface, HTTP client and mock
  scheduler-api.ts  Dummy external scheduling API
  switching.ts Switch policy
  config.ts  Every tunable number
web/         React app: patient flow, check-in, Ops view
docs/        Architecture, matching logic, product decisions
```

## Docs

- [Product decisions](docs/product-decisions.md): problem, choices and trade-offs, metrics, rollout, roadmap
- [Matching logic](docs/matching-logic.md): formula, rules, worked example, schemas
- [Architecture](docs/architecture.md): components, data flow, stack, path to production
- [HIPAA readiness](docs/hipaa-readiness.md): what is in place, what is missing, and the order to close it
- [Persona walkthroughs](docs/persona-walkthroughs.md): four simulated personas, what stopped them and what changed
- [UX review](docs/ux-review.md): what was checked, what changed, what is still open

## Rights

© 2026 Juan David Colorado. All rights reserved. LunaJoy may review and run this work to evaluate my application. Any other use needs my written permission. See [LICENSE](LICENSE).
