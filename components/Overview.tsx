'use client';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend, LabelList } from 'recharts';
import { Card, Kpi, Progress, inr, pct, num, Tag } from './ui';
import { InsightList } from './Decide';

export default function Overview({ st, ask, refresh }: { st: any; ask: (t: string) => void; refresh: () => void }) {
  const s = st.snapshot;
  const k = s.kpis;
  const t = s.target;
  const f = s.forecast;
  const funnel = s.funnel.map((x: any, i: number) => ({ ...x, conv: i > 0 && s.funnel[i - 1].value ? x.value / s.funnel[i - 1].value : null }));
  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">North-star · cash collected before the festival</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-slate-500">Received before fest (recorded)</p>
              <p className="text-3xl font-semibold">{inr(k.cash_received_before_fest_recorded_inr)}</p>
              <p className="text-xs text-slate-500">{k.payments_recorded} receipt{k.payments_recorded === 1 ? '' : 's'} recorded in total ({inr(k.cash_received_recorded_inr)})</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Estimated collectible</p>
              <p className="text-3xl font-semibold text-slate-700">{inr(f.estimated_cash_collected_before_fest_inr)}</p>
              <p className="text-xs text-slate-500"><Tag kind="assumption" /> {pct(f.assumptions_used.collection_rate)} collection</p>
            </div>
          </div>
          <div className="mt-4 space-y-1.5 text-sm">
            <Row l="Confirmed cash value" v={inr(k.confirmed_cash_inr)} />
            <Row l="In-kind value (never becomes cash)" v={inr(k.confirmed_in_kind_inr)} />
            <Row l="Confirmed cash not yet recorded as received" v={inr(Math.max(0, k.confirmed_cash_inr - k.cash_received_recorded_inr))} />
          </div>
          <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">The source data has no bank receipts: "confirmed value" is a reported amount, not cash in hand. Record receipts in <b>Pipeline</b> to replace the estimate with facts.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:col-span-2 xl:grid-cols-3">
          <div className="card p-4">
            <p className="text-xs font-medium text-slate-500">Confirmed partnerships</p>
            <p className="mt-1 text-2xl font-semibold">{k.confirmed_partnerships}<span className="text-base font-normal text-slate-400"> / {t?.confirmed.goal ?? '—'} goal</span></p>
            <Progress value={k.confirmed_partnerships} goal={t?.confirmed.goal} />
            <p className="mt-1 text-xs text-slate-500">{t ? `${t.version}${t.confirmed.gap > 0 ? ` · ${t.confirmed.gap} short` : ' · goal met'}` : 'no target in force'}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-medium text-slate-500">Qualified brands</p>
            <p className="mt-1 text-2xl font-semibold">{k.qualified_brands}<span className="text-base font-normal text-slate-400"> / {t?.qualified.goal ?? '—'} goal</span></p>
            <Progress value={k.qualified_brands} goal={t?.qualified.goal} />
            <p className="mt-1 text-xs text-slate-500">{t ? (t.qualified.gap > 0 ? `${t.qualified.gap} short` : `goal met (+${-t.qualified.gap})`) : ''}</p>
          </div>
          <Kpi label="Confirmed value" value={inr(k.confirmed_value_inr)} sub={`avg deal ${inr(k.avg_confirmed_deal_inr)} · ${k.lost_deals} lost · ${k.withdrawn_deals} withdrawn`} />
          <Kpi label="Open pipeline" value={inr(k.open_pipeline_value_inr)} sub={`${k.open_deals} open deals · ${k.stalled_deals} stalled (${inr(k.stalled_value_inr)})`} tone={k.stalled_deals > k.open_deals / 2 ? 'warn' : 'default'} />
          <Kpi label={f.before_festival ? 'Projected partnerships by fest' : 'Final partnerships (pre-fest)'} value={num(f.projected_confirmed_partnerships, 1)} sub={f.before_festival ? `forecast value ${inr(f.projected_confirmed_value_inr)}` : 'festival has started'} tag={<Tag kind="assumption" />} />
          <Kpi label="Weekly pace" value={t?.recent_pace_per_week ?? '—'} sub={t?.needed_per_week != null ? `need ${t.needed_per_week}/week to hit goal` : 'confirmations per week (last 4 weeks)'} />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Sponsor funnel" subtitle={`As of ${s.as_of}. Brand-level steps count distinct brands; deal steps count opportunities.`} right={<button className="btn-ghost text-xs" onClick={() => ask('Where is the biggest drop in our sponsor funnel, and what does the data say causes it?')}>Ask why</button>}>
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnel} layout="vertical" margin={{ left: 10, right: 60 }}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="label" width={170} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any, _n: any, p: any) => [`${v} ${p.payload.unit}${p.payload.conv != null ? ` (${pct(p.payload.conv)} of previous step)` : ''}`, p.payload.def]} />
                <Bar dataKey="value" fill="#1d4ed8" radius={[0, 4, 4, 0]}>
                  <LabelList dataKey="value" position="right" style={{ fontSize: 11, fill: '#334155' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Confirmed partnerships vs goal" subtitle="Cumulative, by week. The goal steps up when a new target version takes effect.">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={s.trend} margin={{ right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="week_ending" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="confirmed" name="Confirmed" stroke="#1d4ed8" strokeWidth={2.5} dot={false} />
                <Line type="stepAfter" dataKey="confirmed_goal" name="Confirmed goal" stroke="#e11d48" strokeDasharray="5 4" dot={false} />
                <Line type="monotone" dataKey="qualified" name="Qualified brands" stroke="#059669" strokeWidth={2} dot={false} />
                <Line type="stepAfter" dataKey="qualified_goal" name="Qualified goal" stroke="#059669" strokeDasharray="5 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="What needs attention" subtitle="Generated from the data by fixed rules (no AI). Each item can become a task." right={<button className="btn-ghost text-xs" onClick={() => ask('Summarise the top 3 issues in our sponsorship pipeline and what we should do this week.')}>Ask copilot</button>}>
        <InsightList st={st} refresh={refresh} limit={4} />
      </Card>
    </div>
  );
}
function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between gap-3"><span className="text-slate-500">{l}</span><span className="font-medium">{v}</span></div>;
}
