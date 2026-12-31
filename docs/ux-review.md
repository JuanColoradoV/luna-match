# UX review

How the patient flow was checked, what was wrong and what changed. This was a structured review with simulated walkthroughs and browser tests. **No real patients took part**, so it shows where the design was unclear, not how patients would behave.

![Results and first question on a phone, before and after](images/ux-before-after.png)

## What was checked

- **Tasks without instructions:** three simulated first visits. Someone anxious who prefers Spanish, someone postpartum paying without insurance, and someone using only a keyboard.
- **Design critique of every screen** on phone and laptop: what the eye meets first, whether there is one main action, and whether any words promise something the product does not do.
- **Browser tests** of the full flow in Chrome and in WebKit, the engine behind Safari.
- **Measurements** at 360, 390, 768 and 1440 px: tap targets, text left alone on a last line, overflow and alignment.

## What changed

| Problem found | Change |
|---|---|
| The first screen asked a question without saying what the product was | It now opens with what it does and what you get at the end |
| "Your matches" made people look for the answer | The title is the answer: "We recommend Mariana Solís", followed by one sentence of reasons |
| The score was louder than the clinician's name | Small moon beside the profile line. The details say it does not predict how care will go |
| With no specialist available, booking came before the warning | The title says nobody lists that care, a care navigator is the main action, and the closest fit follows |
| After someone set gender aside, the summary still listed it | The summary shows only the preferences in use |
| Cost was missing at the moment of commitment | Length and cost appear beside **Confirm booking**, including that insurance cost was not checked |
| "Your time is booked" contradicted the demo note | "Your demo booking is complete", then "No real appointment was made" |
| Reporting feeling unsafe led to "Talk with a care navigator" but offered another button | "You can change clinicians now", with 911 and 988 as links and no form left to fill in |
| Main buttons could sit below the fold | The main action is visible without scrolling at 360 x 640, 390 x 664, 768 x 954, 1280 x 640 and 1440 x 760 |
| The check-in had no answer after four sessions | "3 or more" |

## Results on the final version

| Check | Result |
|---|---|
| Engine and API tests | 111 of 111 |
| Flow checks, Chrome | 46 of 46 |
| Flow checks, WebKit | 46 of 46 |
| Automated WCAG A and AA checks (axe) on the screens in those flows | No violations |
| Text that overlaps other text, six widths from 360 to 1280, English and Spanish, both engines | None. This check was added after a score was found over a name on wide screens |

The engine and API tests are in this repository (`npm test`). The browser checks were run with local scripts that are not part of it.

## Suggestions not taken

- **Make "Include clinicians of any gender" the main button.** That would nudge someone away from a preference that may matter for their safety. Both choices keep equal weight.
- **Hide the confirmation code.** It shows the booking reached the mock scheduling service.

## Still open

- Test with real patients, starting with people who prefer Spanish.
- Test with a screen reader. The booking flow was tried by hand on one physical phone.
- The ops tables scroll sideways on phones. They were designed for a laptop.
- Collect contact details at booking, with a way to join, reschedule and cancel.

A later round with four simulated personas is in [persona walkthroughs](persona-walkthroughs.md).
