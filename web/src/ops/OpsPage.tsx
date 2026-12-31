import { useRef, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AuditTab } from './AuditTab.tsx';
import { LoadTab } from './LoadTab.tsx';
import { SimulatorTab } from './SimulatorTab.tsx';

const TABS = [
  { id: 'audit', label: 'Audit log', Panel: AuditTab },
  { id: 'simulator', label: 'Simulator', Panel: SimulatorTab },
  { id: 'load', label: 'Clinician load', Panel: LoadTab },
] as const;

export function OpsPage() {
  const [params, setParams] = useSearchParams();
  const found = TABS.findIndex((tab) => tab.id === params.get('tab'));
  const active = found === -1 ? 0 : found;
  const { Panel, id } = TABS[active] ?? TABS[0];
  const list = useRef<HTMLDivElement>(null);

  const select = (index: number) => {
    const tab = TABS[(index + TABS.length) % TABS.length];
    if (!tab) return;
    setParams({ tab: tab.id }, { replace: true });
    list.current?.querySelector<HTMLElement>(`#tab-${tab.id}`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const target: Record<string, number> = {
      ArrowRight: active + 1,
      ArrowLeft: active - 1,
      Home: 0,
      End: TABS.length - 1,
    };
    const next = target[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  };

  return (
    <>
      <h1>Matching operations</h1>
      <div className="tabs" role="tablist" aria-label="Operations views" ref={list} onKeyDown={onKeyDown}>
        {TABS.map((tab, index) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-controls="ops-panel"
            tabIndex={index === active ? 0 : -1}
            onClick={() => select(index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div id="ops-panel" role="tabpanel" aria-labelledby={`tab-${id}`}>
        <Panel />
      </div>
    </>
  );
}
