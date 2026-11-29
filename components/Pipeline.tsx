'use client';
import { Fragment, useMemo, useState } from 'react';
import { Card, inr, pct, api, StageChip, dstr } from './ui';

const STAGES = ['prospecting', 'contacted', 'proposal_sent', 'negotiating', 'partner_confirmed', 'lost', 'withdrawn'];

export default function Pipeline({ st, asOf, refresh, ask }: { st: any; asOf: string; refresh: () => void; ask: (t: string) => void }) {
  const s = st.snapshot;
  const [filter, setFilter] = useState({ stage: 'open', owner: '', q: '', stalled: false });
  const [edit, setEdit] = useState<string | null>(null);
  const [pay, setPay] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const all = useMemo(() => {
    const pipe = new Map<string, any>(s.pipeline.map((o: any) => [o.opportunity_id, o]));
    return buildRows(st, pipe);
  }, [st, s.pipeline]);
  const rows = all.filter((o: any) =>
    (filter.stage === 'all' || (filter.stage === 'open' ? ['prospecting', 'contacted', 'proposal_sent', 'negotiating'].includes(o.stage) : o.stage === filter.stage)) &&
    (!filter.owner || o.owner_id === filter.owner) && (!filter.stalled || o.stalled) &&
    (!filter.q || `${o.brand_name} ${o.opportunity_id} ${o.industry} ${o.campaign_name}`.toLowerCase().includes(filter.q.toLowerCase())));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input" value={filter.stage} onChange={(e) => setFilter({ ...filter, stage: e.target.value })}>
          <option value="open">Open deals</option><option value="all">All deals</option>{STAGES.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <select className="input" value={filter.owner} onChange={(e) => setFilter({ ...filter, owner: e.target.value })}>
          <option value="">All owners</option>{st.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}
        </select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={filter.stalled} onChange={(e) => setFilter({ ...filter, stalled: e.target.checked })} /> stalled only</label>
        <input className="input" placeholder="Search brand, id, industry…" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
        <button className="btn-primary ml-auto" onClick={() => setShowNew((v) => !v)}>{showNew ? 'Close' : 'New opportunity'}</button>
      </div>
      {err && <p className="text-sm text-rose-700">{err}</p>}
      {showNew && <NewOpp st={st} asOf={asOf} onDone={() => { setShowNew(false); refresh(); }} />}
      <Card title={`${rows.length} deals · ${inr(rows.reduce((a: number, o: any) => a + o.proposed_value_inr, 0))} proposed`} subtitle={`State as of ${asOf}. Editing adds a new history version stamped ${asOf} 23:59 IST (earlier dates are unaffected).`} right={<button className="btn-ghost text-xs" onClick={() => ask('Which open deals should we prioritise this week to maximise cash before the festival? Use win probability, value and how long they have been stalled.')}>Ask which to prioritise</button>}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50"><tr>{['Deal', 'Industry', 'Campaign', 'Owner', 'Stage', 'Proposed', 'Confirmed', 'Paid', 'Last change', 'P(win)', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((o: any) => (
                <Fragment key={o.opportunity_id}>
                  <tr className="hover:bg-slate-50">
                    <td className="td"><div className="font-medium">{o.brand_name}</div><div className="text-[11px] text-slate-400">{o.opportunity_id} · {o.support_type}</div></td>
                    <td className="td text-xs">{o.industry}</td>
                    <td className="td text-xs">{o.campaign_name} <span className={`chip ${o.channel_group === 'warm' ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}>{o.channel_group}</span></td>
                    <td className="td text-xs">{o.owner_name}</td>
                    <td className="td"><StageChip s={o.stage} /></td>
                    <td className="td text-right">{inr(o.proposed_value_inr)}</td>
                    <td className="td text-right">{inr(o.confirmed_value_inr)}</td>
                    <td className="td text-right">{o.support_type === 'cash' && o.stage === 'partner_confirmed' ? inr(o.paid_inr) : '—'}</td>
                    <td className="td text-xs">{dstr(o.last_change_ms)}{o.age_days != null && <span className={`ml-1 ${o.stalled ? 'font-semibold text-rose-700' : 'text-slate-400'}`}>({o.age_days}d)</span>}</td>
                    <td className="td text-right">{o.win_probability != null ? pct(o.win_probability) : '—'}</td>
                    <td className="td text-right">
                      <button className="btn-ghost px-2 py-0.5 text-xs" onClick={() => { setEdit(edit === o.opportunity_id ? null : o.opportunity_id); setPay(null); }}>Edit</button>
                      {o.support_type === 'cash' && o.stage === 'partner_confirmed' && <button className="btn-ghost ml-1 px-2 py-0.5 text-xs" onClick={() => { setPay(pay === o.opportunity_id ? null : o.opportunity_id); setEdit(null); }}>Record payment</button>}
                    </td>
                  </tr>
                  {edit === o.opportunity_id && <tr key={o.opportunity_id + '-e'}><td colSpan={11} className="bg-slate-50 p-3"><EditOpp o={o} st={st} asOf={asOf} onDone={() => { setEdit(null); refresh(); }} setErr={setErr} /></td></tr>}
                  {pay === o.opportunity_id && <tr key={o.opportunity_id + '-p'}><td colSpan={11} className="bg-slate-50 p-3"><PayForm o={o} st={st} asOf={asOf} onDone={() => { setPay(null); refresh(); }} /></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Recorded payments" subtitle="Only these count as cash collected. Everything else is an estimate.">
        {st.payments.length === 0 ? <p className="text-sm text-slate-500">No receipts recorded yet. The source dataset contains none.</p> : (
          <table className="w-full"><thead className="bg-slate-50"><tr>{['Payment', 'Deal', 'Amount', 'Paid on', 'Note', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{st.payments.map((p: any) => (
              <tr key={p.payment_id}><td className="td text-xs">{p.payment_id}</td><td className="td">{p.opportunity_id}</td><td className="td">{inr(p.amount_inr, false)}</td><td className="td">{dstr(p.paid_at)}</td><td className="td text-xs">{p.note}</td>
                <td className="td"><button className="btn-ghost px-2 py-0.5 text-xs text-rose-700" onClick={async () => { if (confirm('Delete this payment record?')) { try { await api(`/api/payments?id=${p.payment_id}`, 'DELETE'); refresh(); } catch (e: any) { setErr(e.message); } } }}>Delete</button></td></tr>))}</tbody></table>
        )}
      </Card>
    </div>
  );
}

function buildRows(st: any, pipe: Map<string, any>) {
  // Merge open-pipeline analytics with every opportunity's state at the as-of date.
  return (st.snapshot.opportunity_states as any[]).map((o: any) => ({ ...o, ...(pipe.get(o.opportunity_id) ?? {}) }));
}

function EditOpp({ o, st, asOf, onDone, setErr }: any) {
  const [f, setF] = useState<any>({ stage: o.stage, proposed_value_inr: o.proposed_value_inr, confirmed_value_inr: o.confirmed_value_inr, owner_id: o.owner_id ?? '', note: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await api('/api/opportunities', 'PATCH', { opportunity_id: o.opportunity_id, as_of: asOf, stage: f.stage, proposed_value_inr: Number(f.proposed_value_inr), confirmed_value_inr: f.stage === 'partner_confirmed' ? Number(f.confirmed_value_inr || f.proposed_value_inr) : 0, owner_id: f.owner_id || null, note: f.note || null }); onDone(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs">Stage<br /><select className="input" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>{STAGES.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="text-xs">Proposed ₹<br /><input className="input w-32" type="number" value={f.proposed_value_inr} onChange={(e) => setF({ ...f, proposed_value_inr: e.target.value })} /></label>
      <label className="text-xs">Confirmed ₹<br /><input className="input w-32" type="number" disabled={f.stage !== 'partner_confirmed'} value={f.stage === 'partner_confirmed' ? f.confirmed_value_inr || f.proposed_value_inr : 0} onChange={(e) => setF({ ...f, confirmed_value_inr: e.target.value })} /></label>
      <label className="text-xs">Owner<br /><select className="input" value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}>{st.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></label>
      <label className="flex-1 text-xs">Note<br /><input className="input w-full" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Why the change?" /></label>
      <button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : `Save (as of ${asOf})`}</button>
    </div>
  );
}

function PayForm({ o, asOf, onDone }: any) {
  const [amount, setAmount] = useState<string>(String(Math.max(0, o.confirmed_value_inr - o.paid_inr)));
  const [date, setDate] = useState<string>(asOf);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); setErr(null); try { await api('/api/payments', 'POST', { opportunity_id: o.opportunity_id, amount_inr: Number(amount), paid_date: date, note }); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs">Amount received ₹<br /><input className="input w-36" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="text-xs">Received on<br /><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="flex-1 text-xs">Reference / note<br /><input className="input w-full" value={note} onChange={(e) => setNote(e.target.value)} placeholder="UTR / invoice no." /></label>
      <button className="btn-primary" onClick={save} disabled={busy}>Record receipt</button>
      {err && <span className="text-xs text-rose-700">{err}</span>}
    </div>
  );
}

function NewOpp({ st, asOf, onDone }: any) {
  const [f, setF] = useState<any>({ brand_mode: 'new', brand_id: '', brand_name: '', industry: 'Consumer products', sponsor_campaign_id: st.campaigns_raw[0]?.sponsor_campaign_id, support_type: 'cash', proposed_value_inr: 50000, owner_id: st.team[0]?.owner_id, stage: 'prospecting' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); setErr(null); try { await api('/api/opportunities', 'POST', { ...f, brand_id: f.brand_mode === 'existing' ? f.brand_id : null, as_of: asOf, proposed_value_inr: Number(f.proposed_value_inr) }); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const industries = [...new Set(st.brands.map((b: any) => b.industry))].filter(Boolean) as string[];
  return (
    <Card title="New opportunity" subtitle={`Created as of ${asOf}.`}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Brand<br /><select className="input" value={f.brand_mode} onChange={(e) => setF({ ...f, brand_mode: e.target.value })}><option value="new">New brand</option><option value="existing">Existing brand</option></select></label>
        {f.brand_mode === 'new' ? (<>
          <label className="text-xs">Brand name<br /><input className="input" value={f.brand_name} onChange={(e) => setF({ ...f, brand_name: e.target.value })} /></label>
          <label className="text-xs">Industry<br /><select className="input" value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })}>{industries.map((i) => <option key={i}>{i}</option>)}</select></label>
        </>) : (
          <label className="text-xs">Existing brand<br /><select className="input" value={f.brand_id} onChange={(e) => setF({ ...f, brand_id: e.target.value })}><option value="">Pick…</option>{[...st.brands].sort((a: any, b: any) => a.brand_name.localeCompare(b.brand_name)).map((b: any) => <option key={b.brand_id} value={b.brand_id}>{b.brand_name} ({b.brand_id})</option>)}</select></label>
        )}
        <label className="text-xs">Source campaign<br /><select className="input" value={f.sponsor_campaign_id} onChange={(e) => setF({ ...f, sponsor_campaign_id: e.target.value })}>{st.campaigns_raw.map((c: any) => <option key={c.sponsor_campaign_id} value={c.sponsor_campaign_id}>{c.campaign_name}</option>)}</select></label>
        <label className="text-xs">Type<br /><select className="input" value={f.support_type} onChange={(e) => setF({ ...f, support_type: e.target.value })}><option value="cash">cash</option><option value="in_kind">in_kind</option></select></label>
        <label className="text-xs">Proposed ₹<br /><input className="input w-28" type="number" value={f.proposed_value_inr} onChange={(e) => setF({ ...f, proposed_value_inr: e.target.value })} /></label>
        <label className="text-xs">Stage<br /><select className="input" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>{STAGES.slice(0, 5).map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="text-xs">Owner<br /><select className="input" value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}>{st.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></label>
        <button className="btn-primary" onClick={save} disabled={busy}>Create</button>
        {err && <span className="text-xs text-rose-700">{err}</span>}
      </div>
    </Card>
  );
}
