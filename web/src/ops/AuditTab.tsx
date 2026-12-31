import { RefreshCw } from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { STATES, labelOf } from '../../../shared/options.ts';
import type { MatchAudit, OpsConfig } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { localStamp, plural } from '../format.ts';
import { useLoad, useSlow } from '../hooks.ts';
import { describeRequest, FACTORS, points, ruleName } from './factors.ts';

const loadMatches = (signal: AbortSignal) => api.opsMatches(signal);
const loadConfig = (signal: AbortSignal) => api.opsConfig(signal);

export function AuditTab() {
  const matches = useLoad(loadMatches);
  const config = useLoad(loadConfig);
  const slow = useSlow(matches.loading);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <div className="panel-head">
        <p>Why did a match rank this way? Choose one to see.</p>
        <button type="button" className="button button-secondary" onClick={matches.reload} disabled={matches.loading}>
          <RefreshCw size={16} aria-hidden="true" />
          {matches.loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <SlowServerNote show={slow} />
      {matches.error && <ErrorState message={matches.error} onRetry={matches.reload} />}
      {matches.loading && !matches.data && <Skeleton label="Loading the audit log" />}
      {matches.data?.length === 0 && (
        <div className="empty">
          <p>No matches yet. Run one from the patient view, then refresh this list to inspect it.</p>
          <Link to="/" className="button button-secondary">
            Go to the patient view
          </Link>
        </div>
      )}
      {!!matches.data?.length && (
        <div className="table-scroll table-short" role="region" aria-label="Recent matches" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">State</th>
                <th scope="col">Care</th>
                <th scope="col">Urgency</th>
                <th scope="col" className="num">
                  Candidates
                </th>
                <th scope="col">Top clinician</th>
                <th scope="col" className="num">
                  Top score
                </th>
                <th scope="col">Relaxed</th>
              </tr>
            </thead>
            <tbody>
              {matches.data.map((m) => (
                <tr key={m.match_id} className={m.match_id === selected ? 'is-selected' : undefined}>
                  <th scope="row">
                    <button
                      type="button"
                      className="row-button"
                      aria-pressed={m.match_id === selected}
                      onClick={() => setSelected(m.match_id)}
                    >
                      {localStamp(m.created_at)}
                    </button>
                  </th>
                  <td>{labelOf(STATES, m.state)}</td>
                  <td>{m.appointment_type === 'therapy' ? 'Therapy' : 'Medication'}</td>
                  <td>{m.urgency_level === 'immediate' ? 'Immediate' : 'Flexible'}</td>
                  <td className="num">{m.candidate_count}</td>
                  <td>{m.top_clinician ?? 'Nobody matched'}</td>
                  <td className="num">{m.top_score ?? 'None'}</td>
                  <td>{m.relaxed.join(', ') || 'None'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && <AuditDetail key={selected} matchId={selected} rules={config.data?.rules ?? []} />}
    </>
  );
}

function AuditDetail({ matchId, rules }: { matchId: string; rules: OpsConfig['rules'] }) {
  const load = useCallback((signal: AbortSignal) => api.opsMatch(matchId, signal), [matchId]);
  const { data, error, reload } = useLoad(load);
  const explain = useCallback((signal: AbortSignal) => api.explain(matchId, signal), [matchId]);
  const { data: plain } = useLoad(explain);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (data) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start' });
    }
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton label="Loading match details" rows={2} />;

  return (
    <section className="audit-detail" aria-labelledby="audit-detail-title">
      <h2 id="audit-detail-title" ref={heading} tabIndex={-1}>
        Match from {localStamp(data.created_at)}
      </h2>
      <p className="meta">
        ID {data.match_id} · Engine {data.engine_version} · {data.duration_ms < 1 ? 'under 1' : Math.round(data.duration_ms)} ms
        · Schedule {data.schedule_status === 'live' ? 'live' : 'unavailable'} · Relaxed:{' '}
        {data.relaxed.join(', ') || 'none'}
      </p>
      {plain && (
        <p className="plain-reason">
          <strong>In plain words:</strong> {plain.explanation}
        </p>
      )}
      <div className="audit-columns">
        <RequestList audit={data} />
        <Funnel audit={data} />
        <RulesApplied audit={data} rules={rules} />
      </div>
      <Candidates audit={data} />
    </section>
  );
}

function RequestList({ audit }: { audit: MatchAudit }) {
  return (
    <div>
      <h3>Request</h3>
      <dl className="request-list">
        {describeRequest(audit.request).map(([term, value]) => (
          <Fragment key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

function Funnel({ audit }: { audit: MatchAudit }) {
  const max = Math.max(1, ...audit.funnel.map((step) => step.remaining));
  return (
    <div>
      <h3>Eligibility funnel</h3>
      <ol className="funnel">
        {audit.funnel.map((step, i) => (
          <li key={i}>
            <span>{step.step}</span>
            <strong>{step.remaining}</strong>
            <span className="meter" aria-hidden="true">
              <span style={{ width: `${(step.remaining / max) * 100}%` }} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function RulesApplied({ audit, rules }: { audit: MatchAudit; rules: OpsConfig['rules'] }) {
  const applied = [...new Set(audit.candidates.flatMap((c) => c.rules_applied))];
  return (
    <div>
      <h3>Rules applied</h3>
      {applied.length === 0 ? (
        <p>No override rules applied.</p>
      ) : (
        <ul className="rules">
          {applied.map((id) => (
            <li key={id}>
              <strong>{ruleName(id)}</strong>
              <span>{rules.find((r) => r.id === id)?.description}</span>
              <span className="meta">
                {plural(audit.candidates.filter((c) => c.rules_applied.includes(id)).length, 'candidate')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Candidates({ audit }: { audit: MatchAudit }) {
  const [open, setOpen] = useState<string | null>(null);
  if (audit.candidates.length === 0) return <p className="empty">Nobody was eligible for this request. Choose another match above.</p>;

  return (
    <>
      <h3>Candidates</h3>
      <ul className="legend" aria-label="Score factors and their effective weights">
        {FACTORS.map((factor) => (
          <li key={factor.id}>
            <span className={`swatch factor-${factor.id}`} aria-hidden="true" />
            {factor.label} <span className="meta">weight {points(audit.weights[factor.id])}</span>
          </li>
        ))}
      </ul>
      <div className="table-scroll" role="region" aria-label="Candidate scores" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col" className="num">
                Rank
              </th>
              <th scope="col">Clinician</th>
              <th scope="col" className="num">
                Score
              </th>
              <th scope="col" className="bar-column">
                Points by factor
              </th>
              {FACTORS.map((factor) => (
                <th scope="col" className="num" key={factor.id}>
                  {factor.label}
                </th>
              ))}
              <th scope="col">Rules</th>
            </tr>
          </thead>
          <tbody>
            {audit.candidates.map((c) => {
              const expanded = open === c.clinician_id;
              return (
                <Fragment key={c.clinician_id}>
                  <tr>
                    <td className="num">{c.rank}</td>
                    <th scope="row">
                      <button
                        type="button"
                        className="row-button"
                        aria-expanded={expanded}
                        onClick={() => setOpen(expanded ? null : c.clinician_id)}
                      >
                        {c.full_name}
                      </button>
                    </th>
                    <td className="num">
                      <strong>{c.score}</strong>
                    </td>
                    <td className="bar-column">
                      <span className="stack" aria-hidden="true">
                        {FACTORS.map((factor) => {
                          const value = c.factors.find((f) => f.factor === factor.id)?.points ?? 0;
                          return value > 0 ? (
                            <span
                              key={factor.id}
                              className={`factor-${factor.id}`}
                              style={{ width: `${Math.min(100, value)}%` }}
                              title={`${factor.label}: ${points(value)} points`}
                            />
                          ) : null;
                        })}
                      </span>
                    </td>
                    {FACTORS.map((factor) => (
                      <td className="num" key={factor.id}>
                        {points(c.factors.find((f) => f.factor === factor.id)?.points ?? 0)}
                      </td>
                    ))}
                    <td className="rule-ids">{c.rules_applied.map(ruleName).join(', ') || 'None'}</td>
                  </tr>
                  {expanded && (
                    <tr className="detail-row">
                      <td colSpan={5 + FACTORS.length}>
                        <ul>
                          {c.factors.map((f) => (
                            <li key={f.factor}>
                              <strong>{FACTORS.find((x) => x.id === f.factor)?.label}:</strong> {f.detail} ({points(f.points)} of{' '}
                              {points(f.weight)} points)
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="meta">
        A score can differ from the sum of its points when a rule adds a boost or a cap. Choose a name for factor detail.
      </p>
    </>
  );
}
