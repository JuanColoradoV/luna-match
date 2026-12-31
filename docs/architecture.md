# Architecture

One TypeScript service serves both the API and the built React app. The matching engine is a pure function: clinicians, load, open slots and the clock are passed in, so the same input always gives the same ranking.

## Components

```mermaid
flowchart LR
  subgraph Browser
    P[Patient flow]
    C[After-session check-in]
    O[Ops view]
  end
  subgraph Server["Node 22 and Fastify"]
    API[Routes and zod validation]
    E[Matching engine, pure]
    X[Explanations and notices]
    SW[Switch policy]
    SS[ScheduleSource interface]
  end
  DB[(SQLite: clinicians, load, exposure, audit, appointments)]
  M[Dummy scheduling API, separate HTTP server]

  P --> API
  C --> API
  O --> API
  API --> E
  API --> X
  API --> SW
  API --> SS
  API --> DB
  SS -->|GET /v1/availability| M
  SS -. production .-> EHR[EHR or scheduling feed]
```

## POST /match

```mermaid
sequenceDiagram
  participant W as Web app
  participant A as API
  participant S as ScheduleSource
  participant E as Engine
  participant D as SQLite

  W->>A: POST /api/match
  A->>A: Validate with zod
  alt invalid input
    A-->>W: 400 with a message per field
  end
  A->>D: Read clinicians and load
  A->>S: Get open slots
  alt source fails
    S-->>A: error
    A->>A: Continue with no slot data
  else source answers
    S-->>A: slots per clinician
  end
  A->>E: request, clinicians, load, slots, now
  E->>E: Eligibility, weights, score, rules, sort
  E-->>A: ranked candidates and funnel
  A->>D: Write audit row and top 3 exposure (one transaction)
  A-->>W: Patient-safe results and notices
```

The audit row is written before the response is sent. If the write fails, the request fails, so no unaudited ranking reaches a patient.

## Stack

| Choice | Reason |
|---|---|
| TypeScript everywhere | `shared/types.ts` is one contract for server and web |
| Node 22 and Fastify 5 | Small, fast to start, easy to test in process |
| zod | Validation at the boundary with readable field errors |
| SQLite (better-sqlite3) | Real transactions and constraints with no separate service |
| React and Vite | Modern, simple, static output served by the same process |
| Vitest | Fast tests sharing the Vite config |
| Render, one web service | Free tier, one process, one URL |
| Text templates for explanations | Deterministic, testable, no health data sent to a third party, no cost |

Rejected:

| Alternative | Why not here |
|---|---|
| FastAPI plus React | Two languages and no shared types for a small service. A reasonable choice if the team's data or ML work is in Python |
| Next.js on Vercel | Serverless file systems do not keep a SQLite database, so audit and bookings would need an external database from day one |

## Prototype versus production

| Area | Prototype | Production |
|---|---|---|
| Database | SQLite, in memory on the free host | Postgres with migrations and backups |
| Clinician data | JSON seed | Sync from the credentialing and HR systems of record |
| Schedule | `HttpScheduleSource` reading a dummy API on every match | EHR or scheduling feed, or a data lake, behind the same `ScheduleSource` interface, with a cache, a freshness timestamp, timeouts and retries |
| Load | Seed values plus bookings | Real caseload and session data |
| Ops access | `/ops` is open | Single sign-on, role-based access, access logging |
| Patient identity | None | Authentication; matches and bookings tied to a patient |
| Audit | Append-only through SQL triggers | Write-once storage, retention policy set with legal |
| Encryption | HTTPS from the host | In transit and at rest, managed keys |
| Vendors | Free tier | Business associate agreements (BAAs) with every vendor that touches patient data |
| Care navigation | A flag in the response | A real queue with an owner and a response time |
| Monitoring | Request logs | Metrics, alerts on outage, no-result rate and latency |

## Scaling

**States.** A state is data: a code, a label and a time zone in `shared/options.ts`, plus clinician licences. Each state uses one main time zone today; states with several zones need the patient's own zone.

**Providers.** Each request currently reads all clinicians and asks the schedule source for all of their slots. That is fine for 36 and not for thousands. Next steps: filter by licence and appointment type in the database, request slots only for eligible clinicians, and keep availability in a cache refreshed by the feed.

**Algorithm complexity.** Weights and thresholds live in `server/config.ts`, rules have ids, and each audit row records the engine version and effective weights. A new factor is a new entry in scoring with its own tests. A learned model could later re-order candidates, but only inside the hard constraints and patient preferences, after shadow testing.

## Failure handling

| Failure | Behaviour |
|---|---|
| Schedule source errors | Match still returns; availability and time fit get weight 0; notice "We cannot confirm appointment times right now"; booking and slot lookup return 503 |
| Schedule source hangs | After 1.5 seconds it is treated as down, and the match continues as above |
| Invalid input | 400 with field messages |
| Slot taken, or clinician full, between match and booking | 409; the web app offers other times |
| Nobody eligible | Empty list, offer to widen preferences if that would help, care navigation flag |
| Unexpected error | 500 with a neutral message; detail goes to the log only |

## Privacy and HIPAA considerations

This demo holds synthetic data only. It is not a HIPAA compliance claim, and it should not receive real patient information.

In a real service, intake answers (state, insurance, clinical needs) linked to a person would be protected health information. Before that:

- Collect only what matching needs, and show it only to roles that need it.
- Put BAAs in place for hosting, database, logging and analytics vendors.
- Keep health data out of URLs and logs. The app's own request logs record only the method, route and status: no IP address, ids or answers. The hosting provider keeps its own network logs.
- Encrypt data, control and log access, and define retention and deletion, including how deletion requests work with an append-only audit.
- Have privacy, legal and clinical owners review the design.

The gaps and the order to close them are in [HIPAA readiness](hipaa-readiness.md).

## Known limits

- `/ops` has no authentication. Anyone with the URL can read audit records and clinician load.
- `GET /match/explain` without `match_id` returns the latest match from any visitor. The web app always sends the id.
- There is no patient identity: booking checks only that the clinician was in that match.
- Data resets when the free instance restarts or sleeps.
- The schedule is mocked.
- No rate limiting.
