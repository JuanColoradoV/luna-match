import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { ClinicianLoadRow } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { useLoad, useSlow } from '../hooks.ts';

type Key = 'full_name' | 'active_patients' | 'capacity' | 'utilization' | 'match_count';

const COLUMNS: { key: Key; label: string; numeric?: boolean }[] = [
  { key: 'full_name', label: 'Clinician' },
  { key: 'active_patients', label: 'Active patients', numeric: true },
  { key: 'capacity', label: 'Capacity', numeric: true },
  { key: 'utilization', label: 'Utilization' },
  { key: 'match_count', label: 'Top 3 matches, 24 h', numeric: true },
];

const loadRows = (signal: AbortSignal) => api.opsLoad(signal);

const compare = (a: ClinicianLoadRow, b: ClinicianLoadRow, key: Key): number =>
  key === 'full_name' ? a.full_name.localeCompare(b.full_name) : a[key] - b[key];

export function LoadTab() {
  const { data, error, loading, reload } = useLoad(loadRows);
  const slow = useSlow(loading);
  const [sort, setSort] = useState<{ key: Key; ascending: boolean }>({ key: 'utilization', ascending: false });

  const rows = [...(data?.clinicians ?? [])].sort((a, b) => compare(a, b, sort.key) * (sort.ascending ? 1 : -1));

  const sortBy = (key: Key) =>
    setSort({ key, ascending: sort.key === key ? !sort.ascending : key === 'full_name' });

  return (
    <>
      <div className="panel-head">
        <p>Who has room for new patients? Clinicians stop being offered once they are full; recent matches include earlier ones.</p>
        <button type="button" className="button button-secondary" onClick={reload} disabled={loading}>
          <RefreshCw size={16} aria-hidden="true" />
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <SlowServerNote show={slow} />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <Skeleton label="Loading clinician load" />}
      {data && rows.length === 0 && <p className="empty">No clinicians are set up yet.</p>}
      {rows.length > 0 && (
        <div className="table-scroll" role="region" aria-label="Clinician load" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {COLUMNS.map((column) => {
                  const active = sort.key === column.key;
                  const Icon = !active ? ArrowUpDown : sort.ascending ? ArrowUp : ArrowDown;
                  return (
                    <th
                      scope="col"
                      key={column.key}
                      className={column.numeric ? 'num' : undefined}
                      aria-sort={active ? (sort.ascending ? 'ascending' : 'descending') : undefined}
                    >
                      <button type="button" className="sort-button" onClick={() => sortBy(column.key)}>
                        {column.label}
                        <Icon size={14} aria-hidden="true" />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.clinician_id}>
                  <th scope="row">{row.full_name}</th>
                  <td className="num">{row.active_patients}</td>
                  <td className="num">{row.capacity}</td>
                  <td>
                    <span className="utilization">
                      <span className="meter" aria-hidden="true">
                        <span style={{ width: `${Math.min(100, row.utilization * 100)}%` }} />
                      </span>
                      <span>
                        {Math.round(row.utilization * 100)}%
                        {row.utilization >= 1 ? ' Full' : row.utilization >= 0.85 ? ' High' : ''}
                      </span>
                    </span>
                  </td>
                  <td className="num">{row.match_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
