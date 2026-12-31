/** Always in the header of patient pages, small enough not to alarm anyone who does not need it. */
export function CrisisLink() {
  return (
    <a className="crisis-link" href="tel:988">
      <span>
        In crisis? <span className="crisis-long">Call or text </span>
        <strong>988</strong>
      </span>
    </a>
  );
}

/** Every support line, as plain text at the end of patient pages. */
export function CrisisLines() {
  return (
    <section className="crisis-lines" aria-label="Urgent help">
      <p>
        In crisis, call or text <a href="tel:988">988</a>. In immediate danger, call <a href="tel:911">911</a>.
      </p>
      <p>
        Pregnant or postpartum, call or text <a href="tel:+18338526262">1-833-852-6262</a>.
      </p>
    </section>
  );
}
