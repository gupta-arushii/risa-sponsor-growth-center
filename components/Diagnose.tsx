'use client';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, inr, pct, Health, Tag } from './ui';

export default function Diagnose({ st, ask }: { st: any; ask: (t: string) => void }) {
  const s = st.snapshot;
  const cg = s.channel_groups;
  const chart = s.campaigns.map((c: any) => ({ name: c.campaign_name.replace('Partner ', '').replace('Network ', ''), attempts: c.attempts, 'confirmed value (₹k)': Math.round(c.confirmed_value_inr / 1000), 'open value (₹k)': Math.round(c.open_value_inr / 1000) }));
  return (
    <div className="space-y-5">
      <Card title="Campaign performance" subtitle={`As of ${s.as_of}. Attribution = campaign recorded on the opportunity / qualification (observational, not causal).`} right={<button className="btn-ghost text-xs" onClick={() => ask('Which sponsor campaigns should we scale, change or stop? Show the evidence for each.')}>Ask copilot</button>}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50"><tr>{['Campaign', 'Group', 'Owner', 'Attempts', 'Brands', 'Reply %', '+ve %', 'Meetings', 'Qualified', 'Deals', 'Confirmed', 'Value', 'Win %', 'Open ₹', 'Budget', '₹ / ₹ budget', 'Health'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {s.campaigns.map((c: any) => (
                <tr key={c.sponsor_campaign_id} className="hover:bg-slate-50">
                  <td className="td"><div className="font-medium">{c.campaign_name}</div><div className="text-[11px] text-slate-400">{c.sponsor_campaign_id} · {c.channel} · {c.status}</div></td>
                  <td className="td"><span className={`chip ${c.channel_group === 'warm' ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}>{c.channel_group}</span></td>
                  <td className="td">{c.owner_name}</td>
                  <td className="td text-right">{c.attempts}</td><td className="td text-right">{c.brands_reached}</td>
                  <td className="td text-right">{pct(c.reply_rate)}</td><td className="td text-right">{pct(c.positive_rate)}</td>
                  <td className="td text-right">{c.meetings_held}</td><td className="td text-right">{c.qualified_brands}</td>
                  <td className="td text-right">{c.opportunities}</td><td className="td text-right font-semibold">{c.confirmed}</td>
                  <td className="td text-right">{inr(c.confirmed_value_inr)}</td><td className="td text-right">{pct(c.win_rate)}</td>
                  <td className="td text-right">{inr(c.open_value_inr)}</td>
                  <td className="td text-right">{inr(c.budget_inr)} {c.budget_is_assumption && <span className="chip bg-amber-50 text-amber-800" title="Planning assumption: the source data has no spend">A</span>}</td>
                  <td className="td text-right">{c.return_per_rupee ?? '—'}</td>
                  <td className="td" title={c.health_reason}><Health h={c.health} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500"><span className="chip bg-amber-50 text-amber-800">A</span> = planning assumption (edit in Campaigns). Reply/positive % are per outreach attempt. Qualified = brands whose latest qualification is "qualified" and sourced by the campaign.</p>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Warm vs cold channels" subtitle="Warm = introductions, creator referrals, inbound form. Cold = email and LinkedIn outreach.">
          <div className="grid grid-cols-2 gap-3">
            {cg.map((g: any) => (
              <div key={g.group} className={`rounded-lg p-3 ${g.group === 'warm' ? 'bg-emerald-50' : 'bg-sky-50'}`}>
                <p className="text-xs font-semibold uppercase text-slate-600">{g.group}</p>
                <p className="mt-1 text-2xl font-semibold">{inr(g.confirmed_value_inr)}</p>
                <p className="text-xs text-slate-600">{g.attempts} attempts → {g.brands_reached} brands → {g.meetings_held} meetings → {g.proposals} proposals → <b>{g.confirmed} confirmed</b> · {g.lost} lost</p>
                <p className="text-[11px] text-slate-500">{g.campaigns.join(', ')}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-12} height={48} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="attempts" fill="#94a3b8" />
                <Bar dataKey="confirmed value (₹k)" fill="#059669" />
                <Bar dataKey="open value (₹k)" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Where deals get stuck" subtitle="Win probability by stage, estimated from deals already closed by this date (Laplace-smoothed).">
          <table className="w-full">
            <thead className="bg-slate-50"><tr><th className="th">Stage reached</th><th className="th text-right">Warm P(win)</th><th className="th text-right">n closed</th><th className="th text-right">Cold P(win)</th><th className="th text-right">n closed</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {['prospecting', 'contacted', 'proposal_sent', 'negotiating'].map((st2) => (
                <tr key={st2}><td className="td">{st2.replace('_', ' ')}</td>
                  <td className="td text-right">{pct(s.stage_probabilities.warm[st2].p)}</td><td className="td text-right text-slate-500">{s.stage_probabilities.warm[st2].closed}</td>
                  <td className="td text-right">{pct(s.stage_probabilities.cold[st2].p)}</td><td className="td text-right text-slate-500">{s.stage_probabilities.cold[st2].closed}</td></tr>
              ))}
            </tbody>
          </table>
          <h4 className="mt-4 text-xs font-semibold uppercase text-slate-500">By industry</h4>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50"><tr>{['Industry', 'Brands', 'Qualified', 'Deals', 'Confirmed', 'Value', 'Lost (avg ask)', 'Open: stage mix'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {s.industries.map((i: any) => (
                  <tr key={i.industry}><td className="td font-medium">{i.industry}</td><td className="td text-right">{i.brands}</td><td className="td text-right">{i.qualified}</td><td className="td text-right">{i.opportunities}</td><td className="td text-right">{i.confirmed}</td><td className="td text-right">{inr(i.confirmed_value_inr)}</td>
                    <td className="td text-right">{i.lost} {i.lost ? `(${inr(i.avg_lost_proposed_inr)})` : ''}</td>
                    <td className="td text-xs">{Object.entries(i.open_stage_mix).map(([k, v]) => `${v} ${k.replace('_', ' ')}`).join(', ') || '—'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="Team load" subtitle="Who carries outreach, deals, stalled deals and open tasks.">
        <table className="w-full">
          <thead className="bg-slate-50"><tr>{['Owner', 'Brands owned', 'Outreach events', 'Deals owned', 'Confirmed', 'Confirmed value', 'Open deals', 'Stalled', 'Open value', 'Open tasks'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {s.owners.map((o: any) => (
              <tr key={o.owner_id}><td className="td font-medium">{o.owner_name} <span className="text-xs text-slate-400">{o.owner_id}</span></td><td className="td text-right">{o.brands_owned}</td><td className="td text-right">{o.outreach_events}</td><td className="td text-right">{o.opportunities}</td><td className="td text-right">{o.confirmed}</td><td className="td text-right">{inr(o.confirmed_value_inr)}</td><td className="td text-right">{o.open_deals}</td><td className={`td text-right ${o.stalled_deals ? 'text-rose-700 font-semibold' : ''}`}>{o.stalled_deals}</td><td className="td text-right">{inr(o.open_value_inr)}</td><td className="td text-right">{o.open_tasks}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-500">Data quality: {Object.entries(s.data_quality.duplicate_rows_removed).map(([k, v]) => `${v} duplicate ${k.replace('_', ' ')} rows`).join(', ')} ignored (import retries).</p>
      </Card>
    </div>
  );
}
