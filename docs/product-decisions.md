# Product decisions

Author: Juan David Colorado. Targets and assumptions are labelled. No user research or baseline data was available for this prototype.

## Problem and users

A woman looking for therapy or medication support needs to know quickly that someone suitable can see her, in her state and language, at a cost she understands. A weak or slow match is, by assumption, a reason to drop out before care starts or after one session.

- **Patients:** often on a phone, often tired or anxious. They need a short intake, clear reasons and no surprises.
- **Care operations:** need to see why the engine ranked as it did and test changes safely.
- **Clinicians** (affected, not users of this prototype): need a fair share of new patients without overload.

## Key decisions

### a) In network ranks first; other options stay visible

| | |
|---|---|
| Options | Hide out-of-network clinicians; mix everyone by score; rank in network first and show the rest separately |
| Choice | In network first among clinicians with the same clinical fit. Out of network shown as a labelled group with a self-pay note, plus a notice when the only opening within 72 hours is outside the network |
| Why | Unexpected cost is a likely reason to abandon. The patient should decide rather than have the system hide an option |
| Trade-off | A better or sooner clinician can sit lower on the page |
| Would change our mind | Data showing the second group confuses people or leads to billing complaints, or that patients rarely use it |

### b) Gender and language are never relaxed without consent

| | |
|---|---|
| Options | Silently widen when results are empty; treat preferences as score boosts; ask first |
| Choice | Show nothing that breaks a stated preference until the patient agrees. State licensure is never relaxed |
| Why | For someone with a trauma history, silently swapping a stated preference can break trust |
| Trade-off | An empty screen and one more step, with possible drop-off there |
| Would change our mind | Patients telling us they want "preferred" versus "required" as separate answers. Then we add that choice, rather than relax by default |

### c) Clinical fit comes before speed and before network

| | |
|---|---|
| Options | Let the score decide; exclude non-specialists; rank them last with a clear label |
| Choice | For therapy, someone who covers none of the requested needs is capped at 50 and listed last, under "Other clinicians", with a note that they do not list the help asked for |
| Why | Neither a slot today nor an insurance contract makes someone a trauma specialist. Excluding them would leave some patients with nothing |
| Trade-off | A blunt rule: covering one of several needs counts as fit. When only out-of-network clinicians fit, the patient sees a paid option first, and is told so |
| Would change our mind | Clinical leadership defining which needs require a specialist (then those become hard constraints) |

### d) Show scores, keep prioritization hidden

The brief asks for both.

| | |
|---|---|
| Options | No score; score with full breakdown; score with plain reasons only |
| Choice | Patients see the score and reasons. Weights, load and audit live in Ops |
| Why | Reasons help a patient choose. "This clinician is busy" or "insurance is worth 25 points" does not |
| Trade-off | A number invites comparison and can read as a clinical judgement it is not |
| Would change our mind | Testing that shows people read a lower score as "bad clinician". Then we replace the number with plain fit labels |

### e) Matching keeps working when the schedule source is down

| | |
|---|---|
| Options | Fail the request; show possibly stale times; rank without availability and say so |
| Choice | Rank without availability, state that times cannot be confirmed, and pause booking |
| Why | The patient still learns who fits. LunaJoy's public website carried a notice about an AdvancedMD outage affecting appointment information when checked on 31 December 2026, so this failure mode is real |
| Trade-off | The urgent patient gets a weaker ranking and no booking |
| Would change our mind | A reliable cached schedule with a known age: we would then show times with a "last confirmed" stamp |

### f) Switching: feedback first, safety bypasses everything

| | |
|---|---|
| Options | Free switching; fixed lock-in; feedback-led policy |
| Choice | Ask for feedback, suggest a second session when unclear, approve after two poor sessions. Feeling unsafe goes straight to a person |
| Why | First sessions can feel awkward, and frequent switching restarts care. Safety must never wait on a rule |
| Trade-off | Some patients may leave rather than try again |
| Would change our mind | Drop-off after "try one more session" being higher than after switching |

The prototype returns this decision but does not yet enforce it or notify anyone.

### g) One question at a time, details on request

| | |
|---|---|
| Options | One long form with results beside it; a short stepped intake with a single recommendation |
| Choice | Three short steps, then one recommended clinician and quiet alternatives. Full reasons open on tap, and a booking leaves only its confirmation on screen |
| Why | People arrive tired or anxious. An earlier version showed everything at once and felt overwhelming |
| Trade-off | Two more taps before results, and details are one tap further away |
| Would change our mind | Drop-off between steps, or patients opening every profile before choosing |

## Success metrics

**North Star:** share of matched patients who complete a second session with the same clinician. It reflects a match that worked, not only a booking.

- Definition: patients with at least two completed sessions with one clinician within 45 days of their first match, divided by patients shown at least one match. The 45-day window is an assumption.
- Event source: match audit (exists) joined to session-completed events from the EHR (to be connected, with a patient id).

| Type | Metric | Definition | Event source |
|---|---|---|---|
| Input | Match-to-booking rate | Patients who book within 7 days of a match with results / patients shown results | Audit and bookings |
| Input | Time to first session | Median days from first match to first completed session | Audit and EHR |
| Input | No-result rate | Matches with zero candidates / all matches | Audit |
| Input | Relaxation rate | Matches where a preference was set aside / all matches | Audit (`relaxed`) |
| Outcome | PHQ-9 and GAD-7 change | Score change from intake to week 12 (assumption). PHQ-9 measures depression symptoms, GAD-7 anxiety | Clinical assessments |
| Guardrail | Utilization spread | Gap between the 90th and 10th percentile of active/capacity | Clinician load |
| Guardrail | Switch rate | Patients approved to switch / patients with a first session | Switch decision log and EHR |
| Guardrail | Out-of-network bookings | Insured patients booking out of network / insured bookings | Audit and bookings |
| Guardrail | Complaints | Matching or billing complaints per 100 first sessions | Care navigation records |

**Equity:** every metric cut by language, state and insurance. A gain that leaves a group behind does not count as a win.

## Rollout

1. **Shadow mode.** The engine ranks real intakes; no patient sees it. Care operations review differences from the current process and record baselines.
2. **Small percentage.** About 5% of new intakes in one or two states (assumption).
3. **Expand** by state to 25%, 50%, then all.

Roll back to the current process if, against the shadow baseline (thresholds are proposed targets):

- any licensure error, or any safety report not reaching a person;
- match-to-booking falls by more than 10% relative;
- no-result rate or matching complaints rise clearly and stay up for a week;
- any language, state or insurance group gets materially worse.

## First experiments

| Question | Test | Read |
|---|---|---|
| Do scores help or worry? | Score and reasons versus reasons only | Booking rate, short comprehension question |
| How should out-of-network appear? | Open second group versus collapsed | Booking, out-of-network share, billing complaints |
| Does load balancing cost fit? | Load weight 15 versus 25, first in the simulator, then live | Second-session rate, utilization spread |

## Top risks

| Risk | Mitigation |
|---|---|
| A patient in crisis waits on a matching form | Crisis numbers on every patient page; care navigation owner and response time before launch |
| Stale licence, insurance or capacity data | Named system of record, sync checks, never relax licensure |
| Bias in who gets seen first | Equity cuts, exposure monitoring, clinical review of weight changes |
| Health data exposure | Access control on Ops, BAAs, minimum data, security review before real data |
| Ops weights changed without evidence | Simulator first, versioned config, approval, audit keeps the engine version |
| Schedule feed slow or down | Timeouts, cache with freshness, degraded mode |

## Roadmap

**Now (before real patients):** authentication on Ops and patient identity; Postgres; real clinician and schedule feed; care navigation queue; block switching until feedback is given; count exposure per patient, not per visit.

**Next:** enforce the switch policy at booking; event tracking for the metrics above; specific days and times; "preferred" versus "required" preferences; needs that require a specialist.

**Later:** deeper compatibility (trauma-informed, LGBTQ+ affirming); re-match and retention triggers; weights informed by outcomes, with clinical oversight.

## Assumptions

- The patient gives the state she will be in during sessions.
- Capacity and active caseload are available per clinician.
- Insurance acceptance is known per clinician, without plan-level detail or eligibility checks.
- A score of 0 to 100 is understandable to patients (untested).
- One main time zone per state is good enough for a prototype.

## Open questions for LunaJoy

1. Which system is the source of truth for schedules, and can it be queried in real time?
2. How are matches made today, and what are the current booking and second-session rates?
3. Are PHQ-9 and GAD-7 collected at intake and follow-up?
4. Is out-of-network care something LunaJoy wants to offer in the matching flow?
5. Which needs, if any, require a specialist or certification?
6. Who handles care navigation alerts, and how fast?
7. Should the patient's insurance plan be verified before results are shown?
