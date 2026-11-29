// Independent checks: engine numbers vs. values computed separately in pandas from the xlsx.
import { loadData, snapshot, latestDataDate } from '../lib/engine';
import { planModel } from '../lib/plan';
import { runReadOnlySql, executeTool } from '../lib/copilot';
import { calculate } from '../lib/calc';
import { pool } from '../lib/db';

let fails = 0;
const norm = (v: any): any => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])])) : v);
const eq = (label: string, got: any, want: any) => {
  const ok = JSON.stringify(norm(got)) === JSON.stringify(norm(want));
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};
(async () => {
  const d = await loadData();
  eq('latest data date', latestDataDate(d), '2025-04-20');
  eq('duplicates removed', d.duplicatesRemoved, { interactions: 3, qualification_history: 1, opportunity_history: 2 });
  const s = snapshot(d, '2025-04-20');
  eq('confirmed @0420', s.kpis.confirmed_partnerships, 24);
  eq('confirmed value @0420', s.kpis.confirmed_value_inr, 2240000);
  eq('cash/inkind @0420', [s.kpis.confirmed_cash_inr, s.kpis.confirmed_in_kind_inr], [2000000, 240000]);
  eq('qualified @0420', s.kpis.qualified_brands, 60);
  eq('qual counts @0420', s.qualification_status_counts, { dormant: 63, qualified: 60, engaged: 28, unqualified: 21, unreviewed: 8 });
  eq('open deals/value', [s.kpis.open_deals, s.kpis.open_pipeline_value_inr], [26, 1440000]);
  eq('funnel brands reached', s.funnel.find((f) => f.key === 'brands_touched')!.value, 180);
  eq('funnel replied/positive/meeting', ['brands_replied', 'brands_positive', 'brands_meeting'].map((k) => s.funnel.find((f) => f.key === k)!.value), [109, 74, 60]);
  eq('proposals', s.funnel.find((f) => f.key === 'proposals')!.value, 46);
  eq('target version', s.target?.version, 'Sponsor revised plan');
  const camp = Object.fromEntries(s.campaigns.map((c) => [c.sponsor_campaign_id, [c.attempts, c.confirmed, c.confirmed_value_inr, c.health]]));
  eq('campaign SC01', camp.SC01, [224, 0, 0, 'fix_or_stop']);
  eq('campaign SC02', camp.SC02, [9, 8, 785000, 'scale']);
  eq('campaign SC05', camp.SC05, [21, 9, 785000, 'scale']);
  const m = snapshot(d, '2025-03-14');
  eq('confirmed @0314', m.kpis.confirmed_partnerships, 17);
  eq('confirmed value @0314', m.kpis.confirmed_value_inr, 1505000);
  eq('qualified @0314', m.kpis.qualified_brands, 53);
  eq('target @0314', m.target?.version, 'Sponsor launch plan');
  const a = snapshot(d, '2025-04-11');
  eq('dormant @0411', a.qualification_status_counts.dormant, 53);
  // 26 open deals; O043 last moved 30 Mar (12 days before 11 Apr) so it is not stalled at a 14-day threshold.
  eq('stalled @0411 (14d)', a.kpis.stalled_deals, 25);
  console.log('forecast @0411', a.forecast);
  console.log('forecast @0314', m.forecast);
  console.log('insights', s.insights.map((i: any) => i.title));
  const p = planModel(d);
  console.log('plan base', p.base.totals, p.base.capacity);
  console.log('plan stretch', p.stretch.totals, p.stretch.capacity);
  console.log('sensitivity', p.sensitivity);
  const r = await runReadOnlySql("select stage, count(*) n from opp_state_asof('2025-04-20 23:59:59.999+05:30') group by 1 order by 2 desc");
  console.log('sql', r.rows);
  for (const bad of ['delete from tasks', 'select 1; drop table tasks', "with x as (delete from tasks returning *) select * from x", "select pg_sleep(10)"]) {
    try { await runReadOnlySql(bad); fails++; console.log('FAIL guard allowed:', bad); } catch (e: any) { console.log('PASS guard blocked:', bad, '->', e.message.slice(0, 60)); }
  }
  eq('calc', calculate('round(2000000/2240000*100, 1)'), 89.3);
  eq('calc2', calculate('max(3, 45) + 2^3'), 53);
  const ctx = { data: d, asOf: '2025-04-20', proposals: [] as any[] };
  const t = await executeTool('propose_task', { title: 'Call Cedar Pantry', owner_name: 'Riya', due_date: '2025-04-22', priority: 'high', related_type: 'opportunity', related_id: 'O028' }, ctx);
  console.log('proposal', t, ctx.proposals[0]?.summary);
  const w = await executeTool('what_if', { as_of: '2025-03-14', win: ['O048', 'O028'] }, ctx);
  console.log('what_if', w.current, w.scenario);
  const pl = await executeTool('get_pipeline', { stage: 'open', owner: 'Meera', stalled_only: true }, ctx);
  console.log('pipeline meera stalled', pl.count, pl.total_proposed_inr);
  console.log(fails ? `\n${fails} FAILURES` : '\nALL CHECKS PASSED');
  await pool().end();
})().catch((e) => { console.error(e); process.exit(1); });
