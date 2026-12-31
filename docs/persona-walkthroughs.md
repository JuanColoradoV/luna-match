# Persona walkthroughs

Four simulated personas used the public demo on December 31, 2026. **They are not real people, and no patients or LunaJoy staff took part.** Each simulated session got a situation and a task, saw only screenshots, and knew nothing about the code. This finds confusing screens early. It cannot show how patients would feel or behave.

## What happened

| Persona | Task | Result |
|---|---|---|
| **Marisol, 34**, Florida. Postpartum, anxious, prefers Spanish, phone in one hand | Book someone who speaks Spanish, then change the time | Booked easily. **Could not change the time** |
| **Denise, 53**, Ohio. Menopause, no insurance, unsure with technology | Learn what help exists and what it costs, then switch from therapy to medication | Found prices and switched without starting over. **Her state was missing with no explanation**, and she did not book |
| **Tasha, 27**, Alaska. Trauma history, only a woman, only evenings, wary about data | Find someone safe, then act after two bad sessions | Preference for a woman respected. **Evenings were missed and nobody told her** |
| **Carla, 41**, care operations. Five minutes between meetings | Explain a match, find who is overloaded, see what an outage does | Explained the match. **Could not judge the caseload change** |

## What changed

| Problem | Severity | Change |
|---|---|---|
| Tasha asked for evenings and was recommended someone without them, silently | Blocks | The recommendation says so and names who does have evenings. Every other clinician shows which needs and times they cover |
| Marisol had no way to change a booking | Blocks | "Cancel and choose another time" frees the slot and the place in the caseload |
| Denise's state was not listed | Blocks | The page says the demo covers 11 states and districts |
| Carla could not see if balancing helps | Blocks | The simulator shows each caseload and the average of the first three, before and after |
| "LunaJoy lists therapy at..." was unclear | Hurts | Plain price, also shown before the results when paying without insurance |
| Spanish appeared only in step 3 | Hurts | A line in Spanish on the first screen |
| Nothing said who sees the answers | Hurts | The first screen says reviewers can see them, without names |
| Outage effect unclear, switch hard to find | Hurts | Moved up, with one sentence on what patients can still do |
| Score read as a grade for the clinician | Hurts | "82 of 100 match with your answers" |
| Rule names looked like code | Polish | Plain words |

### Tasha, before and after

<img src="images/personas/tasha-before.png" width="280" alt="Before: Olivia Hart recommended with no mention of evenings"> <img src="images/personas/tasha-after.png" width="280" alt="After: a note says Olivia has no evening times and Naomi Tallman does">

### Marisol, before and after

<img src="images/personas/marisol-before.png" width="280" alt="Before: booking complete with no way to change it"> <img src="images/personas/marisol-after.png" width="280" alt="After: booking complete with a link to cancel and choose another time">

### Carla, before and after

<img src="images/personas/carla-before.png" width="420" alt="Before: ranking changes without caseloads"> <img src="images/personas/carla-after.png" width="420" alt="After: ranking changes with each caseload and an average">

Each fix was replayed in Chrome and in the Safari engine. The personas themselves were not run a second time.

## What worked

- Changing from therapy to medication kept every answer.
- Choosing a time did not book it, and the price was visible before confirming.
- "I felt unsafe or disrespected" allowed an immediate change, with no rating.
- The caseload table was understood at once.

## Still open

- **Spanish interface.** The line on the first screen is a signpost, not a solution. First item I would build.
- **Payment and cancellation terms.** Denise would not book without them. LunaJoy has to define them.
- **"Therapy or medication?"** She did not know which to choose. The guidance needs clinical review.
- **The check-in is easy to miss.** Tasha probably would not have found it alone. In the live service it should arrive after each session.
- **Balancing is shown for one request.** A real decision needs many.

## Next: real people

Five patients, including two who prefer Spanish, and two care coordinators. Same tasks, no help. I would record whether they finish, where they hesitate, and whether they can say why that clinician was recommended.
