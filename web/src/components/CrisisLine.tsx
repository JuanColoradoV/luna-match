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

/** Every support line, in the footer of patient pages. */
export function CrisisLines() {
  return (
    <section className="crisis-lines" aria-label="Urgent help">
      <a href="tel:988">
        Crisis support, call or text <strong>988</strong>
      </a>
      <a href="tel:911">
        Immediate danger, call <strong>911</strong>
      </a>
      <a href="tel:+18338526262">
        Pregnant or postpartum, call or text <strong>1-833-852-6262</strong>
      </a>
    </section>
  );
}
