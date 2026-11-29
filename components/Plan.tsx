'use client';
import { Fragment, useState } from 'react';
import { Card, inr, pct, num, api, Tag, dstr } from './ui';

export default function Plan({ st, asOf, refresh, ask }: { st: any; asOf: string; refresh: () => void; ask: (t: string) => void }) {
  const p = st.plan;
  const [err, setErr] = useState<string | null>(null);
  const op = st.assumptions.filter((a: any) => a.group_name === 'operating');
  const groups: [string, string][] = [['plan_renewals', 'Renewals'], ['plan_warm', 'Warm new sponsors'], ['plan_revive', 'Revive stalled deals'], ['plan_title', 'Title tier'], ['plan_cash', 'Cash conversion'], ['plan_capacity', 'Capacity']];
  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">2025 baseline (fact)</p>
          <p className="mt-2 text-3xl font-semibold">{inr(p.baseline_2025.confirmed_cash_inr)}</p>
          <p className="text-xs text-slate-500">confirmed cash · {p.baseline_2025.confirmed_partnerships} partnerships · {inr(p.baseline_2025.confirmed_value_inr)} incl. in-kind</p>
          <p className="mt-2 text-[11px] text-amber-800">{p.baseline_2025.note}</p>
        </div>
        {(['base', 'stretch'] as const).map((k) => (
          <div key={k} className={`card p-5 ${k === 'stretch' ? 'ring-2 ring-blue-600/30' : ''}`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{k === 'base' ? 'Base case (realistic)' : 'Stretch (ambitious)'}: cash collected before fest</p>
            <p className="mt-2 text-3xl font-semibold">{inr(p[k].totals.cash_collected_before_fest_inr)}</p>
            <p className="text-xs text-slate-500">{num(p[k].totals.signed_deals, 0)} deals · {inr(p[k].totals.signed_value_inr)} signed · {inr(p[k].totals.cash_signed_inr)} cash signed</p>
            <p className={`mt-2 text-xs ${p[k].capacity.ok ? 'text-emerald-700' : 'text-rose-700'}`}>Capacity: {num(p[k].capacity.proposals_needed, 0)} proposals vs {p[k].capacity.proposals_capacity} possible ({pct(p[k].capacity.utilisation)} utilised)</p>
          </div>
        ))}
      </div>

      <Card title="Next-edition funnel model" subtitle="prospects → conversations (meeting) → proposals → signed → cash collected. Same numbers as Slide 1. Edit any assumption below and this recalculates." right={<button className="btn-ghost text-xs" onClick={() => ask('Explain our base and stretch sponsorship targets: which assumptions drive them, which are evidence-backed, and what would make us miss?')}>Ask copilot</button>}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50"><tr>{['Segment', 'Scenario', 'Prospects', 'Conversations', 'Proposals', 'Signed', 'Avg deal', 'Signed value'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.base.segments.map((seg: any, i: number) => (['base', 'stretch'] as const).map((k) => {
                const x = p[k].segments[i];
                return (
                  <tr key={seg.key + k} className={k === 'stretch' ? 'bg-blue-50/40' : ''}>
                    {k === 'base' && <td className="td font-medium" rowSpan={2}>{seg.label}</td>}
                    <td className="td text-xs">{k}</td>
                    <td className="td text-right">{num(x.prospects, 0)}</td><td className="td text-right">{num(x.conversations, 1)}</td><td className="td text-right">{num(x.proposals, 1)}</td>
                    <td className="td text-right font-semibold">{num(x.signed, 1)}</td><td className="td text-right">{inr(x.avg_deal_inr)}</td><td className="td text-right">{inr(x.signed_value_inr)}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
        <h4 className="mt-4 text-xs font-semibold uppercase text-slate-500">What moves the base target most (±10% on one input)</h4>
        <ul className="mt-1 grid gap-1 text-sm sm:grid-cols-2">
          {p.sensitivity.map((x: any) => <li key={x.key} className="flex justify-between gap-2 rounded bg-slate-50 px-2 py-1"><span>{x.label} <Tag kind={x.kind} /></span><span className="font-medium">±{inr(x.impact_of_10pct_inr)}</span></li>)}
        </ul>
      </Card>

      {err && <p className="text-sm text-rose-700">{err}</p>}
      <Card title="Assumptions register" subtitle="Every input is labelled: Fact (computed from the 2025 dataset), Sourced benchmark, or Assumption (judgement). Changes are saved and logged.">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50"><tr>{['Input', 'Type', 'Base', 'Stretch', 'Evidence / reasoning', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              <tr><td colSpan={6} className="bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase text-slate-500">Operating (live dashboard forecast)</td></tr>
              {op.map((a: any) => <ARow key={a.key} a={a} refresh={refresh} setErr={setErr} single />)}
              {groups.map(([g, l]) => (
                <Fragment key={g}>
                  <tr><td colSpan={6} className="bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase text-slate-500">{l}</td></tr>
                  {st.assumptions.filter((a: any) => a.group_name === g).map((a: any) => <ARow key={a.key} a={a} refresh={refresh} setErr={setErr} />)}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Targets st={st} asOf={asOf} refresh={refresh} />
    </div>
  );
}

function fmt(a: any, v: number | null) {
  if (v === null || v === undefined) return '—';
  if (a.unit === 'ratio') return pct(v);
  if (a.unit === 'INR') return inr(v);
  return num(v, 1);
}

function ARow({ a, refresh, setErr, single }: any) {
  const [edit, setEdit] = useState(false);
  const [b, setB] = useState<string>(String(a.base ?? ''));
  const [s, setS] = useState<string>(String(a.stretch ?? ''));
  const save = async () => {
    try { await api('/api/assumptions', 'PATCH', { key: a.key, base: b === '' ? null : Number(b), stretch: single || s === '' ? null : Number(s) }); setEdit(false); refresh(); }
    catch (e: any) { setErr(e.message); }
  };
  return (
    <tr>
      <td className="td max-w-[280px] whitespace-normal text-sm">{a.label}</td>
      <td className="td"><Tag kind={a.kind} /></td>
      <td className="td text-right">{edit ? <input className="input w-24" value={b} onChange={(e) => setB(e.target.value)} /> : fmt(a, a.base)}</td>
      <td className="td text-right">{single ? '' : edit ? <input className="input w-24" value={s} onChange={(e) => setS(e.target.value)} /> : fmt(a, a.stretch)}</td>
      <td className="td max-w-[520px] whitespace-normal text-xs text-slate-600">{a.evidence}</td>
      <td className="td">{edit ? <><button className="btn-primary px-2 py-0.5 text-xs" onClick={save}>Save</button> <button className="btn-ghost px-2 py-0.5 text-xs" onClick={() => setEdit(false)}>Cancel</button></> : <button className="btn-ghost px-2 py-0.5 text-xs" onClick={() => setEdit(true)}>Edit</button>}</td>
    </tr>
  );
}

function Targets({ st, asOf, refresh }: any) {
  const t = st.snapshot.target;
  const [f, setF] = useState<any>({ effective_date: asOf, qualified_brands_goal: t?.qualified.goal ?? 55, confirmed_partnerships_goal: t?.confirmed.goal ?? 28, target_version: '' });
  const [err, setErr] = useState<string | null>(null);
  const save = async () => { setErr(null); try { await api('/api/targets', 'POST', { ...f, qualified_brands_goal: Number(f.qualified_brands_goal), confirmed_partnerships_goal: Number(f.confirmed_partnerships_goal) }); refresh(); } catch (e: any) { setErr(e.message); } };
  return (
    <Card title="Targets (versioned)" subtitle="A new version applies from its effective date; earlier dates keep the old goals.">
      <table className="w-full">
        <thead className="bg-slate-50"><tr>{['Version', 'Effective', 'Qualified brands goal', 'Confirmed partnerships goal', 'Source'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{t?.history.map((h: any, i: number) => <tr key={i}><td className="td">{h.version}</td><td className="td">{dstr(h.effective_at)}</td><td className="td">{h.qualified_goal}</td><td className="td">{h.confirmed_goal}</td><td className="td text-xs">{h.source}</td></tr>)}</tbody>
      </table>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-xs">Effective<br /><input className="input" type="date" value={f.effective_date} onChange={(e) => setF({ ...f, effective_date: e.target.value })} /></label>
        <label className="text-xs">Qualified goal<br /><input className="input w-24" type="number" value={f.qualified_brands_goal} onChange={(e) => setF({ ...f, qualified_brands_goal: e.target.value })} /></label>
        <label className="text-xs">Confirmed goal<br /><input className="input w-24" type="number" value={f.confirmed_partnerships_goal} onChange={(e) => setF({ ...f, confirmed_partnerships_goal: e.target.value })} /></label>
        <label className="text-xs">Label<br /><input className="input" value={f.target_version} placeholder="e.g. Stretch push" onChange={(e) => setF({ ...f, target_version: e.target.value })} /></label>
        <button className="btn-primary" onClick={save}>Add target version</button>
        {err && <span className="text-xs text-rose-700">{err}</span>}
      </div>
    </Card>
  );
}
