import type { SwitchRequest, SwitchResponse } from '../shared/types.ts';

const reply = (decision: SwitchResponse['decision'], message: string, needsPerson = false): SwitchResponse => ({
  decision,
  message,
  needs_care_navigation: needsPerson,
});

/** Pure switch policy. Safety comes first; otherwise a change needs consistent feedback. */
export function decideSwitch(feedback: SwitchRequest['feedback']): SwitchResponse {
  const latest = feedback.at(-1);
  if (!latest) {
    return reply('feedback_required', 'Tell us how your session went first. It helps us find what will work better for you.');
  }
  if (feedback.some((f) => f.reason === 'felt_unsafe')) {
    return reply(
      'care_navigation',
      'We are so sorry. You do not need another session or more feedback to change clinicians. This is a demo, so nobody has been contacted and no report was sent. In the live service, a person on the care navigation team would contact you if you wanted that. If you are in immediate danger, call 911. You can also call or text 988 at any time.',
      true,
    );
  }
  if (latest.rating >= 4) {
    return reply('continue', 'It sounds like your last session went well. We suggest staying with this clinician for now.');
  }
  if (feedback.filter((f) => f.rating <= 2).length >= 2) {
    return reply('approved', 'Thank you for giving it a fair try. You can now choose a new clinician.');
  }
  if (feedback.length >= 3) {
    return reply('care_navigation', 'Thank you for sticking with it. The next step is a conversation with the care navigation team. This is a demo, so nobody has been contacted.', true);
  }
  return reply('try_second_session', 'First sessions can feel unsettled. We suggest one more session, and you are welcome to tell your clinician what would help.');
}
