'use client';
import { useState } from 'react';
import { Card, inr, api, Health } from './ui';

export default function Campaigns({ st, asOf, refresh, ask }: { st: any; asOf: string; refresh: () => void; ask: (t: string) => void }) {
  const perf = new Map(st.snapshot.campaigns.map((c: any) => [c.sponsor_campaign_id, c]));
  const [err, setErr] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showLog, setShowLog] = useState(false);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => setShowNew((v) => !v)}>{showNew ? 'Close' : 'New campaign'}</button>
        <button className="btn-ghost" onClick={() => setShowLog((v) => !v)}>{showLog ? 'Close' : 'Log outreach / reply / meeting'}</button>
        {err && <span className="text-sm text-rose-700">{err}</span>}
      </div>
      {showNew && <NewCampaign st={st} onDone={() => { setShowNew(false); refresh(); }} />}
      {showLog && <LogInteraction st={st} asOf={asOf} onDone={() => { setShowLog(false); refresh(); }} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {st.campaigns_raw.map((c: any) => <CampaignCard key={c.sponsor_campaign_id} c={c} p={perf.get(c.sponsor_campaign_id)} st={st} refresh={refresh} setErr={setErr} ask={ask} />)}
      </div>
    </div>
  );
}

function CampaignCard({ c, p, st, refresh, setErr, ask }: any) {
  const [f, setF] = useState<any>({ status: c.status, budget_inr: c.budget_inr ?? '', owner_id: c.owner_id, notes: c.notes ?? '', budget_is_assumption: c.budget_is_assumption });
  const [busy, setBusy] = useState(false);
  const dirty = f.status !== c.status || String(f.budget_inr) !== String(c.budget_inr ?? '') || f.owner_id !== c.owner_id || (f.notes ?? '') !== (c.notes ?? '') || f.budget_is_assumption !== c.budget_is_assumption;
  const save = async () => {
    setBusy(true);
    try { await api('/api/campaigns', 'PATCH', { sponsor_campaign_id: c.sponsor_campaign_id, status: f.status, budget_inr: f.budget_inr === '' ? null : Number(f.budget_inr), owner_id: f.owner_id, notes: f.notes, budget_is_assumption: f.budget_is_assumption }); refresh(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Card title={<span>{c.campaign_name} <span className="text-xs font-normal text-slate-400">{c.sponsor_campaign_id} · {c.channel}</span></span>} subtitle={c.objective} right={p && <Health h={p.health} />}>
      {p && <p className="mb-3 text-xs text-slate-600">{p.attempts} attempts · {p.brands_reached} brands · {p.meetings_held} meetings · {p.qualified_brands} qualified · {p.opportunities} deals · <b>{p.confirmed} confirmed ({inr(p.confirmed_value_inr)})</b> · open {inr(p.open_value_inr)}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="text-xs">Status<br /><select className="input w-full" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option>active</option><option>paused</option><option>stopped</option></select></label>
        <label className="text-xs">Owner<br /><select className="input w-full" value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}>{st.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></label>
        <label className="text-xs">Budget ₹<br /><input className="input w-full" type="number" value={f.budget_inr} onChange={(e) => setF({ ...f, budget_inr: e.target.value })} /></label>
        <label className="flex items-end gap-1 text-xs"><input type="checkbox" checked={f.budget_is_assumption} onChange={(e) => setF({ ...f, budget_is_assumption: e.target.checked })} /> budget is an assumption</label>
        <label className="col-span-2 text-xs sm:col-span-4">Notes<br /><input className="input w-full" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Decision log, e.g. 'paused: 224 attempts, 0 confirmed'" /></label>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button className="btn-primary" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button className="btn-ghost text-xs" onClick={() => ask(`Diagnose the ${c.campaign_name} campaign (${c.sponsor_campaign_id}): what is working, what is not, and should we scale, change or stop it?`)}>Ask copilot</button>
        <span className="text-[11px] text-slate-400">Audience: {c.audience}</span>
      </div>
    </Card>
  );
}

function NewCampaign({ st, onDone }: any) {
  const [f, setF] = useState<any>({ campaign_name: '', channel: 'introduction', owner_id: st.team[0]?.owner_id, objective: '', audience: '', budget_inr: '', start_date: '', end_date: '' });
  const [err, setErr] = useState<string | null>(null);
  const save = async () => { setErr(null); try { await api('/api/campaigns', 'POST', { ...f, budget_inr: f.budget_inr === '' ? null : Number(f.budget_inr) }); onDone(); } catch (e: any) { setErr(e.message); } };
  return (
    <Card title="New sponsor campaign">
      <div className="grid gap-2 sm:grid-cols-4">
        <input className="input sm:col-span-2" placeholder="Name, e.g. 2025 Sponsor Renewal Drive" value={f.campaign_name} onChange={(e) => setF({ ...f, campaign_name: e.target.value })} />
        <select className="input" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })}><option>introduction</option><option>web_inbound</option><option>email</option><option>linkedin</option></select>
        <select className="input" value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}>{st.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select>
        <input className="input sm:col-span-2" placeholder="Objective" value={f.objective} onChange={(e) => setF({ ...f, objective: e.target.value })} />
        <input className="input sm:col-span-2" placeholder="Audience" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} />
        <input className="input" type="number" placeholder="Budget ₹ (assumption)" value={f.budget_inr} onChange={(e) => setF({ ...f, budget_inr: e.target.value })} />
        <input className="input" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
        <input className="input" type="date" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
        <button className="btn-primary" onClick={save}>Create</button>
      </div>
      {err && <p className="mt-2 text-xs text-rose-700">{err}</p>}
    </Card>
  );
}

function LogInteraction({ st, asOf, onDone }: any) {
  const OUT: Record<string, string[]> = { outreach_sent: ['sent'], introduction_received: ['introduced'], web_inbound: ['interest_submitted'], replied: ['positive', 'neutral', 'not_interested', 'wrong_contact'], meeting_booked: ['scheduled'], meeting_held: ['attended'], opt_out: ['do_not_contact'] };
  const [f, setF] = useState<any>({ brand_id: '', sponsor_campaign_id: st.campaigns_raw[0]?.sponsor_campaign_id, event_type: 'meeting_held', outcome: 'attended', date: asOf, summary: '' });
  const [err, setErr] = useState<string | null>(null);
  const save = async () => { setErr(null); try { await api('/api/interactions', 'POST', f); onDone(); } catch (e: any) { setErr(e.message); } };
  return (
    <Card title="Log sponsor activity" subtitle="Adds an interaction record; funnel and campaign metrics update immediately.">
      <div className="grid gap-2 sm:grid-cols-6">
        <select className="input sm:col-span-2" value={f.brand_id} onChange={(e) => setF({ ...f, brand_id: e.target.value })}><option value="">Brand…</option>{[...st.brands].sort((a: any, b: any) => a.brand_name.localeCompare(b.brand_name)).map((b: any) => <option key={b.brand_id} value={b.brand_id}>{b.brand_name} ({b.brand_id})</option>)}</select>
        <select className="input sm:col-span-2" value={f.sponsor_campaign_id} onChange={(e) => setF({ ...f, sponsor_campaign_id: e.target.value })}>{st.campaigns_raw.map((c: any) => <option key={c.sponsor_campaign_id} value={c.sponsor_campaign_id}>{c.campaign_name}</option>)}</select>
        <select className="input" value={f.event_type} onChange={(e) => setF({ ...f, event_type: e.target.value, outcome: OUT[e.target.value][0] })}>{Object.keys(OUT).map((k) => <option key={k}>{k}</option>)}</select>
        <select className="input" value={f.outcome} onChange={(e) => setF({ ...f, outcome: e.target.value })}>{OUT[f.event_type].map((k) => <option key={k}>{k}</option>)}</select>
        <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <input className="input sm:col-span-4" placeholder="Summary" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
        <button className="btn-primary" onClick={save}>Log</button>
      </div>
      {err && <p className="mt-2 text-xs text-rose-700">{err}</p>}
    </Card>
  );
}
