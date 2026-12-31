import { ArrowDown, ArrowUp, Minus, Plus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { MatchRequest, ScoredCandidate, SimulateResponse, Weights } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { messageOf, useLoad, useSlow } from '../hooks.ts';
import { EXAMPLES } from './examples.ts';
import { describeRequest, FACTORS, points } from './factors.ts';

const loadConfig = (signal: AbortSignal) => api.opsConfig(signal);

/** Starting points for a what-if. Each one sums to 100, like the live weights. */
const PRESETS: { label: string; weights: Weights }[] = [
  { label: 'Fit first', weights: { availability: 5, insurance: 20, specialty: 50, load: 5, time_fit: 20 } },
  { label: 'Speed first', weights: { availability: 60, insurance: 20, specialty: 10, load: 5, time_fit: 5 } },
  { label: 'Balance caseloads', weights: { availability: 10, insurance: 15, specialty: 10, load: 60, time_fit: 5 } },
];

const loadCaseloads = (signal: AbortSignal) => api.opsLoad(signal);

async function loadLatest(signal: AbortSignal): Promise<{ request: MatchRequest | null }> {
  const [latest] = await api.opsMatches(signal);
  return { request: latest ? (await api.opsMatch(latest.match_id, signal)).request : null };
}

export function SimulatorTab() {
  const config = useLoad(loadConfig);
  const latest = useLoad(loadLatest);
  const caseloads = useLoad(loadCaseloads);
  const [source, setSource] = useState(EXAMPLES[0]?.id ?? '');
  const [weights, setWeights] = useState<Weights | null>(null);
  const [outage, setOutage] = useState(false);
  const slowConfig = useSlow(config.loading);

  const current = weights ?? config.data?.weights ?? null;
  const request =
    source === 'latest' ? (latest.data?.request ?? null) : (EXAMPLES.find((e) => e.id === source)?.request ?? null);

  if (config.error) return <ErrorState message={config.error} onRetry={config.reload} />;
  if (!current) {
    return (
      <>
        <SlowServerNote show={slowConfig} />
        <Skeleton label="Loading the simulator" />
      </>
    );
  }

  const fullness = new Map(caseloads.data?.clinicians.map((c) => [c.clinician_id, c.utilization]));
  const allZero = FACTORS.every((factor) => current[factor.id] === 0);

  return (
    <>
      <p className="panel-intro">
        What would different weights change? Nothing live changes, and need fit, then network, still rank first.
      </p>
      <div className="simulator">
        <form className="sim-controls" onSubmit={(event) => event.preventDefault()} aria-label="Simulation settings">
          <div className="field">
            <label htmlFor="sim-source">Request to replay</label>
            <select id="sim-source" value={source} onChange={(event) => setSource(event.target.value)}>
              {EXAMPLES.map((example) => (
                <option key={example.id} value={example.id}>
                  {example.label}
                </option>
              ))}
              <option value="latest" disabled={!latest.data?.request}>
                Latest audited request
              </option>
            </select>
          </div>
          {request && (
            <p className="meta">
              {describeRequest(request)
                .map(([term, value]) => `${term}: ${value}`)
                .join(' · ')}
            </p>
          )}

          <label className="switch">
            <input type="checkbox" role="switch" checked={outage} onChange={() => setOutage(!outage)} />
            <span className="switch-track" aria-hidden="true" />
            Simulate a schedule outage
          </label>

          <fieldset className="field">
            <legend>Weights</legend>
            <div className="presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="button button-secondary"
                  aria-pressed={FACTORS.every((factor) => current[factor.id] === preset.weights[factor.id])}
                  onClick={() => setWeights(preset.weights)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {FACTORS.map((factor) => (
              <div className="slider" key={factor.id}>
                <label htmlFor={`weight-${factor.id}`}>
                  <span className={`swatch factor-${factor.id}`} aria-hidden="true" />
                  {factor.label}
                </label>
                <output htmlFor={`weight-${factor.id}`}>{current[factor.id]}</output>
                <input
                  id={`weight-${factor.id}`}
                  type="range"
                  min={0}
                  max={60}
                  step={1}
                  value={current[factor.id]}
                  onChange={(event) => setWeights({ ...current, [factor.id]: Number(event.target.value) })}
                />
              </div>
            ))}
            <button
              type="button"
              className="button button-quiet"
              onClick={() => setWeights(null)}
              disabled={weights === null}
            >
              <RotateCcw size={16} aria-hidden="true" />
              Reset to live weights
            </button>
          </fieldset>
        </form>

        <div className="sim-results">
          {allZero ? (
            <p className="empty">Give at least one factor a weight above zero to rank candidates.</p>
          ) : request ? (
            <>
              <Comparison request={request} weights={current} outage={outage} caseloads={fullness} />
              {weights && <AcrossSamples weights={current} outage={outage} caseloads={fullness} />}
            </>
          ) : (
            <Skeleton label="Loading the request" />
          )}
        </div>
      </div>
    </>
  );
}

interface ComparisonProps {
  request: MatchRequest;
  weights: Weights;
  outage: boolean;
  /** Share of capacity in use, by clinician. Empty until it loads. */
  caseloads: Map<string, number>;
}

function Comparison({ request, weights, outage, caseloads }: ComparisonProps) {
  const [data, setData] = useState<SimulateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const slow = useSlow(loading);
  const payload = JSON.stringify({ request, weights, schedule_outage: outage });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      api.simulate(JSON.parse(payload) as Parameters<typeof api.simulate>[0], controller.signal).then(
        (response) => {
          if (controller.signal.aborted) return;
          setData(response);
          setError(null);
          setLoading(false);
        },
        (failure: unknown) => {
          if (controller.signal.aborted) return;
          setError(messageOf(failure));
          setLoading(false);
        },
      );
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [payload, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (error) return <ErrorState message={error} onRetry={retry} />;
  if (!data) {
    return (
      <>
        <SlowServerNote show={slow} />
        <Skeleton label="Running the simulation" />
      </>
    );
  }

  /** Whether the change sends this request to people with more room. */
  const topThree = (ranked: ScoredCandidate[]): number | null => {
    const shares = ranked.slice(0, 3).map((c) => caseloads.get(c.clinician_id));
    if (shares.length === 0 || shares.some((share) => share === undefined)) return null;
    return Math.round((shares.reduce<number>((sum, share) => sum + (share ?? 0), 0) / shares.length) * 100);
  };
  const share = (id: string) => (caseloads.has(id) ? `${Math.round((caseloads.get(id) ?? 0) * 100)}%` : '');
  const before = new Map(data.baseline.map((c) => [c.clinician_id, c]));
  const after = new Set(data.simulated.map((c) => c.clinician_id));
  const dropped = data.baseline.filter((c) => !after.has(c.clinician_id));
  const moved = data.simulated.filter((c) => before.get(c.clinician_id)?.rank !== c.rank).length + dropped.length;

  return (
    <div className={loading ? 'is-stale' : undefined} aria-busy={loading}>
      <SlowServerNote show={slow} />
      <p className="effective">
        Weights in use, after adjusting for urgency and factors that do not apply:{' '}
        {FACTORS.map((f) => `${f.label} ${points(data.effective_weights[f.id])}`).join(', ')}.
      </p>
      {data.schedule_status === 'unavailable' && (
        <p>
          <strong>During an outage</strong> patients still get this ranked list, without times. They cannot book until the
          schedule is back.
        </p>
      )}
      <p role="status" className="meta">
        {moved === 0 ? 'No positions change.' : `${moved} of ${data.simulated.length + dropped.length} positions differ.`}
        {topThree(data.baseline) !== null &&
          topThree(data.simulated) !== null &&
          ` Average caseload of the first three: ${topThree(data.baseline)}% before, ${topThree(data.simulated)}% after. This is one request, not a forecast.`}
      </p>
      {data.simulated.length === 0 && dropped.length === 0 ? (
        <p className="empty">Nobody is eligible for this request. Choose another one to replay.</p>
      ) : (
        <div className="table-scroll" role="region" aria-label="Ranking before and after" tabIndex={0}>
          <table className="sim-table">
            <thead>
              <tr>
                <th scope="col" className="num">
                  After
                </th>
                <th scope="col">Clinician</th>
                <th scope="col">Change</th>
                <th scope="col" className="num">
                  Caseload
                </th>
                <th scope="col" className="num col-before">
                  Before
                </th>
                <th scope="col" className="num col-before">
                  Score before
                </th>
                <th scope="col" className="num">
                  Score after
                </th>
              </tr>
            </thead>
            <tbody>
              {data.simulated.map((c) => {
                const was = before.get(c.clinician_id);
                return (
                  <tr key={c.clinician_id}>
                    <td className="num">{c.rank}</td>
                    <th scope="row">{c.full_name}</th>
                    <td>
                      <Change before={was} after={c} />
                    </td>
                    <td className="num">{share(c.clinician_id)}</td>
                    <td className="num col-before">{was?.rank ?? 'None'}</td>
                    <td className="num col-before">{was?.score ?? 'None'}</td>
                    <td className="num">
                      <strong>{c.score}</strong>
                      {was && <span className="was">was {was.score}</span>}
                    </td>
                  </tr>
                );
              })}
              {dropped.map((c) => (
                <tr key={c.clinician_id}>
                  <td className="num">None</td>
                  <th scope="row">{c.full_name}</th>
                  <td>
                    <span className="change change-down">
                      <ArrowDown size={14} aria-hidden="true" />
                      Left the list
                    </span>
                  </td>
                  <td className="num">{share(c.clinician_id)}</td>
                  <td className="num col-before">{c.rank}</td>
                  <td className="num col-before">{c.score}</td>
                  <td className="num">
                    None<span className="was">was {c.score}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Change({ before, after }: { before: ScoredCandidate | undefined; after: ScoredCandidate }) {
  const delta = before ? before.rank - after.rank : null;
  const [Icon, label, tone] =
    delta === null
      ? [Plus, 'New', 'up']
      : delta > 0
        ? [ArrowUp, `Up ${delta}`, 'up']
        : delta < 0
          ? [ArrowDown, `Down ${-delta}`, 'down']
          : [Minus, 'Same', 'same'];
  return (
    <span className={`change change-${tone}`}>
      <Icon size={14} aria-hidden="true" />
      {label}
    </span>
  );
}

/** One request can mislead, so the same change is tried on every sample. */
function AcrossSamples({ weights, outage, caseloads }: Omit<ComparisonProps, 'request'>) {
  const [runs, setRuns] = useState<SimulateResponse[] | null>(null);
  const payload = JSON.stringify({ weights, schedule_outage: outage });

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const change = JSON.parse(payload) as { weights: Weights; schedule_outage: boolean };
      Promise.all(EXAMPLES.map(({ request }) => api.simulate({ request, ...change }, controller.signal))).then(
        (all) => !controller.signal.aborted && setRuns(all),
        () => !controller.signal.aborted && setRuns(null),
      );
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [payload]);

  if (!runs) return null;
  const firsts = runs.map((run) => ({ before: run.baseline[0], after: run.simulated[0] }));
  const changed = firsts.filter(({ before, after }) => before?.clinician_id !== after?.clinician_id).length;
  const average = (ids: (string | undefined)[]) => {
    const shares = ids.flatMap((id) => (id && caseloads.has(id) ? [caseloads.get(id) ?? 0] : []));
    return shares.length ? `${Math.round((shares.reduce((sum, share) => sum + share, 0) / shares.length) * 100)}%` : 'unknown';
  };

  return (
    <div className="across">
      <h3>Across the {runs.length} sample requests</h3>
      <p>
        The first recommendation changes in {changed}. Average caseload of the first recommendation:{' '}
        {average(firsts.map((f) => f.before?.clinician_id))} before, {average(firsts.map((f) => f.after?.clinician_id))}{' '}
        after. A real decision needs many real requests.
      </p>
    </div>
  );
}
