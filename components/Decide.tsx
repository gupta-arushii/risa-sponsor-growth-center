'use client';
import { useMemo, useState } from 'react';
import { Card, inr, pct, num, api, Health, StageChip, Tag } from './ui';
import { TaskForm } from './Tasks';

export function InsightList({ st, refresh, limit }: { st: any; refresh: () => void; limit?: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const items = st.snapshot.insights.slice(0, limit ?? 99);
  if (!items.length) return <p className="text-sm text-slate-500">Nothing flagged at this date.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((i: any) => (
        <li key={i.id} className="py-3">
          <div className="flex items-start gap-3">
            <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${i.severity === 'high' ? 'bg-rose-500' : i.severity === 'medium' ? 'bg-amber-500' : 'bg-slate-400'}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{i.title}</p>
              <p className="mt-0.5 text-xs text-slate-600">{i.detail}</p>
              {i.action && <p className="mt-1 text-xs text-blue-800">Suggested action: {i.action.title}</p>}
            </div>
            {i.action && <button className="btn-ghost shrink-0 text-xs" onClick={() => setOpen(open === i.id ? null : i.id)}>{open === i.id ? 'Close' : 'Create task'}</button>}
          </div>
          {open === i.id && (
            <div className="ml-5 mt-3">
              <TaskForm team={st.team} initial={{ title: i.action.title, description: `${i.title}\n${i.detail}`, owner_id: i.action.owner_id ?? '', related_type: i.action.related_type, related_id: i.action.related_id ?? '', priority: i.severity === 'high' ? 'high' : 'medium' }} onDone={() => { setOpen(null); refresh(); }} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function Decide({ st, asOf, ask, refresh }: { st: any; asOf: string; ask: (t: string) => void; refresh: () => void }) {
  const s = st.snapshot;
  const open = s.pipeline;
  const [win, setWin] = useState<string[]>([]);
  const [lose, setLose] = useState<string[]>([]);
  const [rate, setRate] = useState<number>(s.forecast.assumptions_used.collection_rate);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (arr: string[], set: (v: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  const run = async () => {
    setBusy(true); setErr(null);
    try { setRes(await api('/api/whatif', 'POST', { asOf, win, lose, collection_rate: rate })); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const groups = useMemo(() => ({
    scale: s.campaigns.filter((c: any) => c.health === 'scale'),
    watch: s.campaigns.filter((c: any) => c.health === 'watch' || c.health === 'too_early'),
    stop: s.campaigns.filter((c: any) => c.health === 'fix_or_stop'),
  }), [s.campaigns]);
  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-3">
        {([['scale', 'Scale', 'bg-emerald-50 border-emerald-200'], ['watch', 'Change / watch', 'bg-amber-50 border-amber-200'], ['stop', 'Fix or stop', 'bg-rose-50 border-rose-200']] as const).map(([k, l, c]) => (
          <div key={k} className={`rounded-xl border p-4 ${c}`}>
            <p className="text-sm font-semibold">{l}</p>
            <ul className="mt-2 space-y-2">
              {(groups as any)[k].length === 0 && <li className="text-xs text-slate-500">No campaigns here.</li>}
              {(groups as any)[k].map((c: any) => (
                <li key={c.sponsor_campaign_id} className="rounded-lg bg-white/80 p-2">
                  <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{c.campaign_name}</span><span className="text-xs text-slate-500">{c.sponsor_campaign_id}</span></div>
                  <p className="text-xs text-slate-600">{c.attempts} attempts · {c.confirmed} confirmed · {inr(c.confirmed_value_inr)} · win {pct(c.win_rate)}</p>
                  <p className="text-[11px] text-slate-500">{c.health_reason}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">Thresholds (same as Slide 3): <b>Scale</b> = 3+ confirmed and win rate ≥ 60%. <b>Fix or stop</b> = 30+ attempts and 0 confirmed. <b>Too early</b> = under 10 attempts and 3 deals. Everything else: watch weekly.</p>

      <Card title="Recommended actions" subtitle="Rule-based findings from the current data. Turn any of them into an owned task." right={<button className="btn-ghost text-xs" onClick={() => ask('Rank the 3 actions that would add the most cash before the festival, with owners and evidence.')}>Ask copilot to rank</button>}>
        <InsightList st={st} refresh={refresh} />
      </Card>

      <Card title="What-if simulator" subtitle="Nothing is saved. Probabilities come from deals already closed in the data (by stage and channel group); stalled deals are discounted." right={<Tag kind="assumption" />}>
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="max-h-[360px] overflow-auto rounded-lg border border-slate-200">
            <table className="w-full">
              <thead className="sticky top-0 bg-slate-50"><tr><th className="th">Deal</th><th className="th">Stage</th><th className="th text-right">Proposed</th><th className="th text-right">P(win)</th><th className="th">Assume</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {open.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>{s.event.before_festival ? 'No open deals.' : 'Festival has started: open deals cannot add pre-fest cash. Pick an earlier as-of date to simulate.'}</td></tr>}
                {open.map((o: any) => (
                  <tr key={o.opportunity_id}>
                    <td className="td"><span className="font-medium">{o.brand_name}</span> <span className="text-xs text-slate-400">{o.opportunity_id}</span>{o.stalled && <span className="chip ml-1 bg-rose-50 text-rose-700">stalled {o.age_days}d</span>}</td>
                    <td className="td"><StageChip s={o.stage} /></td>
                    <td className="td text-right">{inr(o.proposed_value_inr)}</td>
                    <td className="td text-right">{pct(o.win_probability)}</td>
                    <td className="td text-xs">
                      <label className="mr-2"><input type="checkbox" checked={win.includes(o.opportunity_id)} onChange={() => { toggle(win, setWin, o.opportunity_id); setLose(lose.filter((x) => x !== o.opportunity_id)); }} /> win</label>
                      <label><input type="checkbox" checked={lose.includes(o.opportunity_id)} onChange={() => { toggle(lose, setLose, o.opportunity_id); setWin(win.filter((x) => x !== o.opportunity_id)); }} /> lose</label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3">
            <label className="block text-sm">Collection rate before fest: <b>{pct(rate)}</b>
              <input type="range" min={0} max={1} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full" />
            </label>
            <button className="btn-primary w-full justify-center" onClick={run} disabled={busy}>{busy ? 'Running…' : 'Run scenario'}</button>
            {err && <p className="text-xs text-rose-700">{err}</p>}
            {res && (
              <table className="w-full text-sm">
                <thead><tr><th className="th"></th><th className="th text-right">Now</th><th className="th text-right">Scenario</th></tr></thead>
                <tbody>
                  {[['Partnerships', 'projected_confirmed_partnerships', (v: number) => num(v, 1)], ['Confirmed value', 'projected_confirmed_value_inr', inr], ['Cash signed', 'projected_cash_signed_inr', inr], ['Cash collected (est.)', 'estimated_cash_collected_before_fest_inr', inr]].map(([l, key, fmt]: any) => (
                    <tr key={key}><td className="td text-slate-500">{l}</td><td className="td text-right">{fmt(res.current[key])}</td><td className={`td text-right font-semibold ${res.delta[key] > 0 ? 'text-emerald-700' : res.delta[key] < 0 ? 'text-rose-700' : ''}`}>{fmt(res.scenario[key])}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
