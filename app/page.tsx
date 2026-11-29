'use client';
import { useCallback, useEffect, useState } from 'react';
import Overview from '@/components/Overview';
import Diagnose from '@/components/Diagnose';
import Decide from '@/components/Decide';
import Pipeline from '@/components/Pipeline';
import Campaigns from '@/components/Campaigns';
import Tasks from '@/components/Tasks';
import Plan from '@/components/Plan';
import Activity from '@/components/Activity';
import Copilot from '@/components/Copilot';

const TABS = [
  { id: 'overview', label: 'Measure', hint: 'Funnel, targets, cash' },
  { id: 'diagnose', label: 'Diagnose', hint: 'Campaigns, bottlenecks' },
  { id: 'decide', label: 'Decide', hint: 'Actions, what-if' },
  { id: 'pipeline', label: 'Pipeline', hint: 'Deals & payments' },
  { id: 'campaigns', label: 'Campaigns', hint: 'Status, budgets, activity' },
  { id: 'tasks', label: 'Tasks', hint: 'Owners & deadlines' },
  { id: 'plan', label: 'Plan & assumptions', hint: 'Next-edition target' },
  { id: 'activity', label: 'Activity log', hint: 'Changes & reset' },
];
const PRESETS = [
  { d: '2025-01-31', l: '31 Jan' },
  { d: '2025-03-15', l: '15 Mar · target raised' },
  { d: '2025-04-11', l: '11 Apr · fest eve' },
];

export default function Home() {
  const [tab, setTab] = useState('overview');
  const [asOf, setAsOf] = useState<string | null>(null);
  const [state, setState] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [prefill, setPrefill] = useState<string | null>(null);

  const load = useCallback(async (d?: string | null) => {
    setLoading(true);
    try {
      const r = await fetch(`/api/state${d ? `?asOf=${d}` : ''}`, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Failed to load');
      setState(j); setErr(null);
      if (!d) setAsOf(j.as_of);
    } catch (e: any) { setErr(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(null); }, [load]);
  const refresh = useCallback(() => load(asOf), [load, asOf]);
  const pickDate = (d: string) => { setAsOf(d); load(d); };
  const ask = (text: string) => { setChatOpen(true); setPrefill(text); };

  const s = state?.snapshot;
  return (
    <div className="flex min-h-screen">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
            <div className="min-w-[220px]">
              <h1 className="text-base font-semibold tracking-tight">CampusFest Sponsor Growth Center</h1>
              <p className="text-xs text-slate-500">Challenge B · maximise sponsorship cash collected before the festival · <span className="text-amber-700">synthetic 2025 dataset</span></p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-medium text-slate-500">As of</label>
              <input type="date" className="input py-1" value={asOf ?? ''} min="2025-01-15" max={state?.latest_data_date} onChange={(e) => e.target.value && pickDate(e.target.value)} />
              {PRESETS.map((p) => <button key={p.d} onClick={() => pickDate(p.d)} className={`btn-ghost py-1 text-xs ${asOf === p.d ? 'ring-2 ring-blue-500/40' : ''}`}>{p.l}</button>)}
              {state && <button onClick={() => pickDate(state.latest_data_date)} className={`btn-ghost py-1 text-xs ${asOf === state.latest_data_date ? 'ring-2 ring-blue-500/40' : ''}`}>Latest ({state.latest_data_date.slice(5)})</button>}
              {loading && <span className="text-xs text-slate-400">loading…</span>}
            </div>
            <div className="ml-auto flex items-center gap-3">
              {s && <span className={`chip ${s.event.before_festival ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>{s.event.before_festival ? `${s.event.days_to_festival} days to festival (12 Apr)` : 'Festival held 12–13 Apr 2025'}</span>}
              <button className="btn-primary" onClick={() => setChatOpen((o) => !o)}>{chatOpen ? 'Hide copilot' : 'Ask Growth Copilot'}</button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-4">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} title={t.hint}
                className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${tab === t.id ? 'border-blue-700 text-blue-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{t.label}</button>
            ))}
          </nav>
        </header>
        <main className="flex-1 p-5">
          {err && <div className="card mb-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><b>Could not load data.</b> {err}</div>}
          {!state && !err && <p className="p-10 text-center text-slate-500">Loading the sponsor dataset…</p>}
          {state && asOf && (
            <>
              {tab === 'overview' && <Overview st={state} ask={ask} refresh={refresh} />}
              {tab === 'diagnose' && <Diagnose st={state} ask={ask} />}
              {tab === 'decide' && <Decide st={state} asOf={asOf} ask={ask} refresh={refresh} />}
              {tab === 'pipeline' && <Pipeline st={state} asOf={asOf} refresh={refresh} ask={ask} />}
              {tab === 'campaigns' && <Campaigns st={state} asOf={asOf} refresh={refresh} ask={ask} />}
              {tab === 'tasks' && <Tasks st={state} refresh={refresh} />}
              {tab === 'plan' && <Plan st={state} asOf={asOf} refresh={refresh} ask={ask} />}
              {tab === 'activity' && <Activity st={state} refresh={refresh} />}
            </>
          )}
          <footer className="mt-8 text-center text-[11px] text-slate-400">All brand, contact and outreach records are synthetic (provided by RISA Labs). Values marked "Assumption" are planning inputs, not source data. Edits are saved to Postgres and stamped at the selected as-of date.</footer>
        </main>
      </div>
      {chatOpen && state && asOf && (
        <aside className="sticky top-0 h-screen w-full max-w-[440px] shrink-0 border-l border-slate-200 bg-white">
          <Copilot asOf={asOf} latest={state.latest_data_date} configured={state.gemini_configured} onChanged={refresh} prefill={prefill} clearPrefill={() => setPrefill(null)} team={state.team} />
        </aside>
      )}
    </div>
  );
}
