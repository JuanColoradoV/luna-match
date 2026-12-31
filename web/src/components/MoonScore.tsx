import { t } from '../i18n/index.ts';

interface MoonPhaseProps {
  /** Illuminated fraction, 0 to 1. */
  fraction: number;
  size: number;
}

/**
 * A waxing moon seen from the northern hemisphere. The terminator is half an
 * ellipse with horizontal radius r * |1 - 2k|, which makes the lit area exactly
 * k times the area of the disc.
 */
export function MoonPhase({ fraction, size }: MoonPhaseProps) {
  const k = Math.min(1, Math.max(0, fraction));
  const c = 24;
  const r = 21;
  const rx = r * Math.abs(1 - 2 * k);
  const terminatorSweep = k > 0.5 ? 1 : 0;
  const lit = `M ${c} ${c - r} A ${r} ${r} 0 0 1 ${c} ${c + r} A ${rx} ${r} 0 0 ${terminatorSweep} ${c} ${c - r} Z`;

  return (
    <svg className="moon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle className="moon-night" cx={c} cy={c} r="23.5" />
      {k >= 1 ? <circle className="moon-lit" cx={c} cy={c} r={r} /> : <path className="moon-lit" d={lit} />}
    </svg>
  );
}

export function MoonScore({ score, short = false }: { score: number; short?: boolean }) {
  return (
    <span className="moon-score" role="img" aria-label={t('{score} out of 100 match with your answers', { score })}>
      <MoonPhase fraction={score / 100} size={short ? 24 : 28} />
      <span aria-hidden="true">
        <strong>{score}</strong>
        {' '}
        {t(short ? 'of 100' : 'of 100 match with your answers')}
      </span>
    </span>
  );
}
