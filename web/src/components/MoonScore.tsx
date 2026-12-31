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

export function MoonScore({ score, size = 40 }: { score: number; size?: 40 | 72 }) {
  return (
    <span className={`moon-score moon-score-${size}`} role="img" aria-label={`Match score ${score} out of 100`}>
      <MoonPhase fraction={score / 100} size={size} />
      <span className="moon-score-text" aria-hidden="true">
        <span className="moon-score-number">{score}</span>
        <span className="moon-score-scale">{size === 72 ? 'of 100 match' : 'of 100'}</span>
      </span>
    </span>
  );
}
