/** Two parts that fit together as one full moon: a patient and the right clinician. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path fill="var(--brand-700)" d="M30 6.077A26 26 0 0 0 30 57.923Q8 32 30 6.077Z" />
      <path fill="var(--gold)" d="M34 6.077A26 26 0 0 1 34 57.923Q12 32 34 6.077Z" />
    </svg>
  );
}
