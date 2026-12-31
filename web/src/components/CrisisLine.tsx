/** Shown on every patient page. Each phrase is its own block link, so tap targets never overlap. */
export function CrisisLine() {
  return (
    <aside className="crisis" aria-label="Crisis support">
      <div className="crisis-inner">
        <a href="tel:988">
          In crisis? Call or text <strong>988</strong>.
        </a>
        <a href="tel:911">
          In immediate danger, call <strong>911</strong>.
        </a>
        <a href="tel:+18338526262" className="crisis-maternal">
          Pregnant or postpartum: National Maternal Mental Health Hotline, <strong>1-833-852-6262</strong>, call or text.
        </a>
      </div>
    </aside>
  );
}
