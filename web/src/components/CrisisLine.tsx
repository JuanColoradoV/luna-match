import { isSpanish, t } from '../i18n/index.ts';

/** Always in the header of patient pages, small enough not to alarm anyone who does not need it. */
export function CrisisLink() {
  return (
    <a className="crisis-link" href="tel:988">
      <span>
        {t('In crisis?')} <span className="crisis-long">{t('Call or text')} </span>
        <strong>988</strong>
      </span>
    </a>
  );
}

const Tel = ({ to, children }: { to: string; children: string }) => <a href={`tel:${to}`}>{children}</a>;

/** Every support line, as plain text at the end of patient pages. The Spanish options are the ones each line publishes. */
export function CrisisLines() {
  return (
    <section className="crisis-lines" aria-label={t('Urgent help')}>
      {isSpanish() ? (
        <>
          <p>
            En crisis, llame al <Tel to="988">988</Tel> y oprima 2, o envíe AYUDA al <a href="sms:988">988</a>. En peligro
            inmediato, llame al <Tel to="911">911</Tel>.
          </p>
          <p>
            En el embarazo o posparto, llame o escriba al <Tel to="+18338526262">1-833-852-6262</Tel>. Atienden en español.
          </p>
        </>
      ) : (
        <>
          <p>
            In crisis, call or text <Tel to="988">988</Tel>. In immediate danger, call <Tel to="911">911</Tel>.
          </p>
          <p>
            Pregnant or postpartum, call or text <Tel to="+18338526262">1-833-852-6262</Tel>.
          </p>
        </>
      )}
    </section>
  );
}
