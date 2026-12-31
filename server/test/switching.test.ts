import { describe, expect, it } from 'vitest';
import type { SessionFeedback } from '../../shared/types.ts';
import { decideSwitch } from '../switching.ts';

const rated = (...ratings: SessionFeedback['rating'][]) => ratings.map((rating) => ({ rating }));

describe('switch policy', () => {
  it.each([
    ['no feedback', [], 'feedback_required', false],
    ['felt unsafe, even after a good rating', [{ rating: 5, reason: 'felt_unsafe' } as const], 'care_navigation', true],
    ['felt unsafe earlier', [{ rating: 1, reason: 'felt_unsafe' } as const, ...rated(5)], 'care_navigation', true],
    ['latest session went well', rated(1, 1, 4), 'continue', false],
    ['two poor sessions', rated(2, 1), 'approved', false],
    ['three middling sessions', rated(3, 3, 3), 'care_navigation', true],
    ['one poor session', rated(1), 'try_second_session', false],
    ['two mixed sessions', rated(2, 3), 'try_second_session', false],
  ])('%s', (_name, feedback, decision, alerted) => {
    expect(decideSwitch(feedback)).toMatchObject({ decision, care_navigation_alerted: alerted });
  });
});
