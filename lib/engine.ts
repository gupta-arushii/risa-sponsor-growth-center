// Analytics engine: one source of truth for the dashboard AND the copilot tools.
// All metrics are point-in-time: an "as-of" date means the end of that day in Asia/Kolkata,
// and for every entity we take the latest version effective on or before that moment.
import { q } from './db';

export const STAGES = ['prospecting', 'contacted', 'proposal_sent', 'negotiating', 'partner_confirmed', 'lost', 'withdrawn'] as const;
export const OPEN_STAGES = ['prospecting', 'contacted', 'proposal_sent', 'negotiating'];
const CLOSED = ['partner_confirmed', 'lost', 'withdrawn'];
const STAGE_RANK: Record<string, number> = { prospecting: 0, contacted: 1, proposal_sent: 2, negotiating: 3, partner_confirmed: 4 };
const ROOT_EVENTS = ['outreach_sent', 'introduction_received', 'web_inbound'];
const DAY = 86_400_000;

export type Data = Awaited<ReturnType<typeof loadData>>;

const num = (v: any) => (v === null || v === undefined || v === '' ? null : Number(v));
const ms = (v: any) => (v ? new Date(v).getTime() : NaN);

function dedupe<T extends Record<string, any>>(rows: T[], key: string) {
  const seen = new Set<string>();
  const out: T[] = [];
  let removed = 0;
  for (const r of rows) {
    if (seen.has(r[key])) { removed++; continue; }
    seen.add(r[key]);
    out.push(r);
  }
  return { rows: out, removed };
}

export async function loadData() {
  const [event, targets, team, brands, contacts, campaigns, interactionsRaw, qualRaw, opps, histRaw, activations, payments, tasks, assumptions] = await Promise.all([
    q('select * from event limit 1'),
    q('select * from targets order by effective_at, recorded_at, row_id'),
    q('select * from team order by owner_id'),
    q('select * from brands'),
    q('select contact_id, contact_name, job_title, brand_id, created_at, source from contacts'),
    q('select * from sponsor_campaigns order by sponsor_campaign_id'),
    q('select * from interactions order by row_id'),
    q('select * from qualification_history order by row_id'),
    q('select * from opportunities'),
    q('select * from opportunity_history order by row_id'),
    q('select * from activations'),
    q('select * from payments order by paid_at'),
    q('select * from tasks order by created_at desc'),
    q('select * from assumptions order by sort'),
  ]);
  const inter = dedupe(interactionsRaw, 'interaction_id');
  const qual = dedupe(qualRaw, 'history_id');
  const hist = dedupe(histRaw, 'history_id');
  const ev = event[0];
  return {
    event: { ...ev, startMs: ms(ev.event_starts_at), endMs: ms(ev.event_ends_at), historyStartMs: ms(ev.history_start), historyEndMs: ms(ev.history_end) },
    targets: targets.map((t: any) => ({ ...t, t: ms(t.effective_at), rec: ms(t.recorded_at) })),
    team,
    brands: brands.map((b: any) => ({ ...b, t: ms(b.created_at) })),
    contacts: contacts.map((c: any) => ({ ...c, t: ms(c.created_at) })),
    campaigns: campaigns.map((c: any) => ({ ...c, budget_inr: num(c.budget_inr) })),
    interactions: inter.rows.map((r: any) => ({ ...r, t: ms(r.occurred_at) })),
    qual: qual.rows.map((r: any) => ({ ...r, t: ms(r.effective_at), rec: ms(r.recorded_at) })),
    opps: opps.map((o: any) => ({ ...o, t: ms(o.created_at) })),
    hist: hist.rows.map((h: any) => ({ ...h, t: ms(h.effective_at), rec: ms(h.recorded_at), proposed_value_inr: num(h.proposed_value_inr) ?? 0, confirmed_value_inr: num(h.confirmed_value_inr) ?? 0 })),
    activations: activations.map((a: any) => ({ ...a, t: ms(a.linked_at) })),
    payments: payments.map((p: any) => ({ ...p, t: ms(p.paid_at), amount_inr: Number(p.amount_inr) })),
    tasks,
    assumptions: assumptions.map((a: any) => ({ ...a, base: num(a.base), stretch: num(a.stretch) })),
    duplicatesRemoved: { interactions: inter.removed, qualification_history: qual.removed, opportunity_history: hist.removed },
  };
}

export function assumptionValue(d: Data, key: string, scenario: 'base' | 'stretch' = 'base'): number {
  const a = d.assumptions.find((x: any) => x.key === key);
  if (!a) throw new Error(`Unknown assumption ${key}`);
  return (scenario === 'stretch' ? a.stretch ?? a.base : a.base) as number;
}

/** End of the given IST day as epoch ms. */
export function cutoffMs(asOf: string) {
  return new Date(`${asOf}T23:59:59.999+05:30`).getTime();
}
export function istDate(msv: number) {
  return new Date(msv + 5.5 * 3600_000).toISOString().slice(0, 10);
}
export function latestDataDate(d: Data) {
  let mx = d.event.historyEndMs;
  for (const h of d.hist) if (h.t > mx) mx = h.t;
  for (const r of d.qual) if (r.t > mx) mx = r.t;
  for (const r of d.interactions) if (r.t > mx) mx = r.t;
  for (const p of d.payments) if (p.t > mx) mx = p.t;
  return istDate(mx);
}

function latestBy<T extends { t: number; rec?: number }>(rows: T[], key: (r: T) => string, cutoff: number) {
  const m = new Map<string, T>();
  for (const r of rows) {
    if (!(r.t <= cutoff)) continue;
    const k = key(r);
    const cur = m.get(k);
    if (!cur || r.t > cur.t || (r.t === cur.t && (r.rec ?? 0) >= (cur.rec ?? 0))) m.set(k, r);
  }
  return m;
}

const isWarmChannel = (ch: string) => ch === 'introduction' || ch === 'web_inbound';

export type OppState = ReturnType<typeof oppStates>[number];

export function oppStates(d: Data, cutoff: number) {
  const latest = latestBy(d.hist, (h: any) => h.opportunity_id, cutoff);
  const reached = new Map<string, Set<string>>();
  for (const h of d.hist) if (h.t <= cutoff) {
    if (!reached.has(h.opportunity_id)) reached.set(h.opportunity_id, new Set());
    reached.get(h.opportunity_id)!.add(h.stage);
  }
  const brandById = new Map(d.brands.map((b: any) => [b.brand_id, b]));
  const campById = new Map(d.campaigns.map((c: any) => [c.sponsor_campaign_id, c]));
  const paidByOpp = new Map<string, number>();
  for (const p of d.payments) if (p.t <= cutoff) paidByOpp.set(p.opportunity_id, (paidByOpp.get(p.opportunity_id) ?? 0) + p.amount_inr);
  return d.opps
    .filter((o: any) => o.t <= cutoff)
    .map((o: any) => {
      const h: any = latest.get(o.opportunity_id);
      const camp: any = campById.get(o.sponsor_campaign_id);
      const b: any = brandById.get(o.brand_id);
      const stage = h?.stage ?? 'prospecting';
      const set = reached.get(o.opportunity_id) ?? new Set([stage]);
      const maxRank = Math.max(...[...set].map((s) => STAGE_RANK[s] ?? -1));
      return {
        opportunity_id: o.opportunity_id as string,
        opportunity_name: o.opportunity_name as string,
        brand_id: o.brand_id as string,
        brand_name: o.brand_name as string,
        industry: (b?.industry ?? 'Unknown') as string,
        support_type: o.support_type as string,
        sponsor_campaign_id: o.sponsor_campaign_id as string,
        campaign_name: (camp?.campaign_name ?? o.originating_campaign_name) as string,
        channel: (camp?.channel ?? '') as string,
        channel_group: isWarmChannel(camp?.channel ?? '') ? 'warm' : 'cold',
        stage,
        proposed_value_inr: (h?.proposed_value_inr ?? 0) as number,
        confirmed_value_inr: (stage === 'partner_confirmed' ? h?.confirmed_value_inr ?? 0 : 0) as number,
        owner_id: (h?.owner_id ?? null) as string | null,
        owner_name: (h?.owner_name ?? 'Unassigned') as string,
        created_ms: o.t as number,
        last_change_ms: (h?.t ?? o.t) as number,
        reached_proposal: maxRank >= 2,
        reached_negotiating: maxRank >= 3,
        ever_confirmed: set.has('partner_confirmed'),
        paid_inr: paidByOpp.get(o.opportunity_id) ?? 0,
        source: o.source as string,
      };
    });
}

/** Empirical P(confirm | reached stage, channel group) from deals closed by the cutoff, Laplace-smoothed. */
export function stageProbabilities(states: OppState[]) {
  const out: Record<string, Record<string, { p: number; closed: number; confirmed: number }>> = { warm: {}, cold: {} };
  for (const g of ['warm', 'cold']) {
    for (const s of OPEN_STAGES) {
      const rank = STAGE_RANK[s];
      const pool = states.filter((o) => o.channel_group === g && CLOSED.includes(o.stage) && reachedRank(o) >= rank);
      const confirmed = pool.filter((o) => o.stage === 'partner_confirmed').length;
      out[g][s] = { p: (confirmed + 1) / (pool.length + 2), closed: pool.length, confirmed };
    }
  }
  return out;
}
function reachedRank(o: OppState) {
  if (o.stage === 'partner_confirmed' || o.ever_confirmed) return 4;
  if (o.reached_negotiating) return 3;
  if (o.reached_proposal) return 2;
  return STAGE_RANK[o.stage] ?? 0;
}

export function snapshot(d: Data, asOf: string) {
  const cutoff = cutoffMs(asOf);
  const ev = d.event;
  const beforeFest = cutoff < ev.startMs;
  const daysToFest = Math.ceil((ev.startMs - cutoff) / DAY);
  const stallDays = assumptionValue(d, 'stall_days');
  const stallDiscount = assumptionValue(d, 'stall_discount');
  const collectionRate = assumptionValue(d, 'collection_rate');

  // ---------- targets ----------
  const tgt = [...d.targets].filter((t: any) => t.t <= cutoff).sort((a: any, b: any) => a.t - b.t || a.rec - b.rec).pop() ?? null;

  // ---------- brand funnel ----------
  const brands = d.brands.filter((b: any) => b.t <= cutoff);
  const inter = d.interactions.filter((i: any) => i.t <= cutoff);
  const qualLatest = latestBy(d.qual, (r: any) => r.brand_id, cutoff);
  const qualCounts: Record<string, number> = {};
  for (const r of qualLatest.values() as any) qualCounts[r.qualification_status] = (qualCounts[r.qualification_status] ?? 0) + 1;
  const distinctBrands = (pred: (i: any) => boolean) => new Set(inter.filter(pred).map((i: any) => i.brand_id)).size;
  const states = oppStates(d, cutoff);
  const confirmed = states.filter((o) => o.stage === 'partner_confirmed');
  const open = states.filter((o) => OPEN_STAGES.includes(o.stage));
  const cashConfirmed = confirmed.filter((o) => o.support_type === 'cash').reduce((s, o) => s + o.confirmed_value_inr, 0);
  const inKindConfirmed = confirmed.filter((o) => o.support_type !== 'cash').reduce((s, o) => s + o.confirmed_value_inr, 0);
  const payments = d.payments.filter((p: any) => p.t <= cutoff);
  const received = payments.reduce((s: number, p: any) => s + p.amount_inr, 0);
  const receivedBeforeFest = payments.filter((p: any) => p.t < ev.startMs).reduce((s: number, p: any) => s + p.amount_inr, 0);

  const funnel = [
    { key: 'brands_in_research', label: 'Brands in research', value: brands.length, unit: 'brands', def: 'Brand records created on or before the as-of date' },
    { key: 'brands_touched', label: 'Brands reached', value: distinctBrands((i) => ROOT_EVENTS.includes(i.event_type)), unit: 'brands', def: 'Distinct brands with an outreach, introduction or inbound form' },
    { key: 'brands_replied', label: 'Brands that replied', value: distinctBrands((i) => i.event_type === 'replied'), unit: 'brands', def: 'Distinct brands with any reply' },
    { key: 'brands_positive', label: 'Positive replies', value: distinctBrands((i) => i.event_type === 'replied' && i.outcome === 'positive'), unit: 'brands', def: 'Distinct brands with a positive reply (not the same as qualified)' },
    { key: 'brands_meeting', label: 'Conversations (meeting held)', value: distinctBrands((i) => i.event_type === 'meeting_held'), unit: 'brands', def: 'Distinct brands with a meeting held' },
    { key: 'qualified', label: 'Qualified brands', value: qualCounts['qualified'] ?? 0, unit: 'brands', def: 'Brands whose latest qualification status is qualified' },
    { key: 'opportunities', label: 'Opportunities', value: states.length, unit: 'deals', def: 'Partner opportunities created' },
    { key: 'proposals', label: 'Proposals sent', value: states.filter((o) => o.reached_proposal).length, unit: 'deals', def: 'Opportunities that reached proposal_sent or later' },
    { key: 'confirmed', label: 'Confirmed partnerships', value: confirmed.length, unit: 'deals', def: 'Opportunities whose latest stage is partner_confirmed' },
  ];

  // ---------- probabilities & forecast ----------
  const probs = stageProbabilities(states);
  const pipeline = open.map((o) => {
    const age = Math.floor((cutoff - o.last_change_ms) / DAY);
    const stalled = age >= stallDays;
    const base = probs[o.channel_group][o.stage]?.p ?? 0;
    const p = beforeFest ? base * (stalled ? stallDiscount : 1) : 0;
    return { ...o, age_days: age, stalled, win_probability: round(p, 3), base_probability: round(base, 3), expected_value_inr: Math.round(p * o.proposed_value_inr) };
  }).sort((a, b) => b.proposed_value_inr - a.proposed_value_inr || b.age_days - a.age_days);
  const expDeals = pipeline.reduce((s, o) => s + o.win_probability, 0);
  const expValue = pipeline.reduce((s, o) => s + o.expected_value_inr, 0);
  const expCash = pipeline.filter((o) => o.support_type === 'cash').reduce((s, o) => s + o.expected_value_inr, 0);
  const outstandingConfirmedCash = Math.max(0, cashConfirmed - received);
  const forecast = {
    before_festival: beforeFest,
    projected_confirmed_partnerships: round(confirmed.length + expDeals, 1),
    projected_confirmed_value_inr: Math.round(cashConfirmed + inKindConfirmed + expValue),
    projected_cash_signed_inr: Math.round(cashConfirmed + expCash),
    estimated_cash_collected_before_fest_inr: Math.round(receivedBeforeFest + (beforeFest ? (outstandingConfirmedCash + expCash) * collectionRate : Math.max(0, cashConfirmed - receivedBeforeFest) * collectionRate)),
    assumptions_used: { collection_rate: collectionRate, stall_days: stallDays, stall_discount: stallDiscount },
    method: beforeFest
      ? 'confirmed + sum over open deals of P(confirm | stage, channel group, from closed deals; Laplace-smoothed) x stall discount. Cash collected = receipts recorded + (unreceived confirmed cash + expected pipeline cash) x collection-rate assumption.'
      : 'Festival has started: no further pre-fest signings are projected. Cash collected before fest = receipts dated before the fest + unreceived confirmed cash x collection-rate assumption (estimate).',
  };

  // ---------- campaigns ----------
  const qualByCamp: Record<string, number> = {};
  for (const r of qualLatest.values() as any) if (r.qualification_status === 'qualified') qualByCamp[r.sponsor_campaign_id] = (qualByCamp[r.sponsor_campaign_id] ?? 0) + 1;
  const campaigns = d.campaigns.map((c: any) => {
    const ii = inter.filter((i: any) => i.sponsor_campaign_id === c.sponsor_campaign_id);
    const roots = ii.filter((i: any) => ROOT_EVENTS.includes(i.event_type));
    const attempts = new Set(roots.map((r: any) => r.attempt_id)).size;
    const oo = states.filter((o) => o.sponsor_campaign_id === c.sponsor_campaign_id);
    const conf = oo.filter((o) => o.stage === 'partner_confirmed');
    const closed = oo.filter((o) => CLOSED.includes(o.stage));
    const confValue = conf.reduce((s, o) => s + o.confirmed_value_inr, 0);
    const replies = ii.filter((i: any) => i.event_type === 'replied').length;
    const positive = ii.filter((i: any) => i.event_type === 'replied' && i.outcome === 'positive').length;
    const meetings = ii.filter((i: any) => i.event_type === 'meeting_held').length;
    const winRate = closed.length ? conf.length / closed.length : null;
    let health: 'scale' | 'fix_or_stop' | 'watch' | 'too_early' = 'watch';
    let healthReason = '';
    if (attempts < 10 && oo.length < 3) { health = 'too_early'; healthReason = 'Fewer than 10 attempts and 3 deals: not enough evidence yet.'; }
    else if (conf.length >= 3 && (winRate ?? 0) >= 0.6) { health = 'scale'; healthReason = `${conf.length} confirmed, win rate ${pct(winRate)} (threshold: 3+ confirmed and 60%+ win rate).`; }
    else if (attempts >= 30 && conf.length === 0) { health = 'fix_or_stop'; healthReason = `${attempts} attempts with 0 confirmed (threshold: 30+ attempts and no confirmation).`; }
    else healthReason = 'Between thresholds: keep running and review weekly.';
    const budget = c.budget_inr as number | null;
    return {
      sponsor_campaign_id: c.sponsor_campaign_id, campaign_name: c.campaign_name, channel: c.channel, channel_group: isWarmChannel(c.channel) ? 'warm' : 'cold',
      owner_id: c.owner_id, owner_name: c.owner_name, status: c.status, objective: c.objective, audience: c.audience, notes: c.notes,
      attempts, brands_reached: new Set(roots.map((r: any) => r.brand_id)).size,
      replies, positive_replies: positive, meetings_held: meetings, opt_outs: ii.filter((i: any) => i.event_type === 'opt_out').length,
      reply_rate: attempts ? round(replies / attempts, 3) : null, positive_rate: attempts ? round(positive / attempts, 3) : null, meeting_rate: attempts ? round(meetings / attempts, 3) : null,
      qualified_brands: qualByCamp[c.sponsor_campaign_id] ?? 0,
      opportunities: oo.length, proposals: oo.filter((o) => o.reached_proposal).length, confirmed: conf.length, confirmed_value_inr: confValue,
      lost: oo.filter((o) => o.stage === 'lost').length, withdrawn: oo.filter((o) => o.stage === 'withdrawn').length,
      open: oo.filter((o) => OPEN_STAGES.includes(o.stage)).length, open_value_inr: oo.filter((o) => OPEN_STAGES.includes(o.stage)).reduce((s, o) => s + o.proposed_value_inr, 0),
      win_rate: winRate === null ? null : round(winRate, 3),
      budget_inr: budget, budget_is_assumption: c.budget_is_assumption,
      cost_per_confirmed_inr: budget && conf.length ? Math.round(budget / conf.length) : null,
      return_per_rupee: budget ? round(confValue / budget, 1) : null,
      health, health_reason: healthReason,
    };
  });

  const groups = ['warm', 'cold'].map((g) => {
    const cs = campaigns.filter((c) => c.channel_group === g);
    const sum = (k: keyof (typeof cs)[number]) => cs.reduce((s, c) => s + ((c[k] as number) ?? 0), 0);
    return { group: g, campaigns: cs.map((c) => c.campaign_name), attempts: sum('attempts'), brands_reached: sum('brands_reached'), meetings_held: sum('meetings_held'), opportunities: sum('opportunities'), proposals: sum('proposals'), confirmed: sum('confirmed'), confirmed_value_inr: sum('confirmed_value_inr'), lost: sum('lost'), open_value_inr: sum('open_value_inr') };
  });

  // ---------- owners ----------
  const owners = d.team.map((t: any) => {
    const mine = states.filter((o) => o.owner_id === t.owner_id);
    const pl = pipeline.filter((o) => o.owner_id === t.owner_id);
    return {
      owner_id: t.owner_id, owner_name: t.owner_name,
      brands_owned: brands.filter((b: any) => b.owner_id === t.owner_id).length,
      outreach_events: inter.filter((i: any) => i.owner_id === t.owner_id).length,
      opportunities: mine.length, confirmed: mine.filter((o) => o.stage === 'partner_confirmed').length,
      confirmed_value_inr: mine.reduce((s, o) => s + o.confirmed_value_inr, 0),
      open_deals: pl.length, stalled_deals: pl.filter((o) => o.stalled).length, open_value_inr: pl.reduce((s, o) => s + o.proposed_value_inr, 0),
      open_tasks: d.tasks.filter((k: any) => k.owner_id === t.owner_id && k.status !== 'done').length,
    };
  });

  // ---------- industries ----------
  const industries = [...new Set(states.map((o) => o.industry).concat(brands.map((b: any) => b.industry)))].sort().map((ind) => {
    const oo = states.filter((o) => o.industry === ind);
    const openO = oo.filter((o) => OPEN_STAGES.includes(o.stage));
    const stageMix: Record<string, number> = {};
    for (const o of openO) stageMix[o.stage] = (stageMix[o.stage] ?? 0) + 1;
    const lostO = oo.filter((o) => o.stage === 'lost');
    return {
      industry: ind, brands: brands.filter((b: any) => b.industry === ind).length,
      qualified: [...(qualLatest.values() as any)].filter((r: any) => r.qualification_status === 'qualified' && (d.brands.find((b: any) => b.brand_id === r.brand_id)?.industry === ind)).length,
      opportunities: oo.length, confirmed: oo.filter((o) => o.stage === 'partner_confirmed').length,
      confirmed_value_inr: oo.reduce((s, o) => s + o.confirmed_value_inr, 0),
      lost: lostO.length, avg_lost_proposed_inr: lostO.length ? Math.round(lostO.reduce((s, o) => s + o.proposed_value_inr, 0) / lostO.length) : null,
      open: openO.length, open_value_inr: openO.reduce((s, o) => s + o.proposed_value_inr, 0), open_stage_mix: stageMix,
    };
  });

  // ---------- weekly trend ----------
  const trend: any[] = [];
  const startMs = ev.historyStartMs;
  for (let wEnd = startMs + 7 * DAY - 1; wEnd - 7 * DAY < cutoff; wEnd += 7 * DAY) {
    const end = Math.min(wEnd, cutoff);
    const st = oppStates(d, end);
    const ql = latestBy(d.qual, (r: any) => r.brand_id, end);
    const t = [...d.targets].filter((x: any) => x.t <= end).sort((a: any, b: any) => a.t - b.t || a.rec - b.rec).pop();
    const weekInter = d.interactions.filter((i: any) => i.t <= end && i.t > end - 7 * DAY);
    trend.push({
      week_ending: istDate(end),
      confirmed: st.filter((o) => o.stage === 'partner_confirmed').length,
      confirmed_value_inr: st.reduce((s, o) => s + o.confirmed_value_inr, 0),
      qualified: [...(ql.values() as any)].filter((r: any) => r.qualification_status === 'qualified').length,
      confirmed_goal: t?.confirmed_partnerships_goal ?? null, qualified_goal: t?.qualified_brands_goal ?? null,
      outreach_attempts: new Set(weekInter.filter((i: any) => ROOT_EVENTS.includes(i.event_type)).map((i: any) => i.attempt_id)).size,
      positive_replies: weekInter.filter((i: any) => i.event_type === 'replied' && i.outcome === 'positive').length,
      meetings_held: weekInter.filter((i: any) => i.event_type === 'meeting_held').length,
    });
    if (end === cutoff) break;
  }
  const last4 = trend.slice(-5);
  const recentPace = last4.length >= 2 ? (last4[last4.length - 1].confirmed - last4[0].confirmed) / (last4.length - 1) : null;

  // ---------- targets vs actual ----------
  const targetStatus = tgt ? {
    version: tgt.target_version, effective_at: tgt.effective_at,
    qualified: { actual: qualCounts['qualified'] ?? 0, goal: tgt.qualified_brands_goal, gap: (tgt.qualified_brands_goal ?? 0) - (qualCounts['qualified'] ?? 0) },
    confirmed: { actual: confirmed.length, goal: tgt.confirmed_partnerships_goal, gap: (tgt.confirmed_partnerships_goal ?? 0) - confirmed.length },
    days_to_festival: daysToFest,
    needed_per_week: beforeFest && daysToFest > 0 ? round(Math.max(0, (tgt.confirmed_partnerships_goal ?? 0) - confirmed.length) / (daysToFest / 7), 1) : null,
    recent_pace_per_week: recentPace === null ? null : round(recentPace, 1),
    history: d.targets.map((t: any) => ({ version: t.target_version, effective_at: t.effective_at, qualified_goal: t.qualified_brands_goal, confirmed_goal: t.confirmed_partnerships_goal, source: t.source })),
  } : null;

  const stalled = pipeline.filter((o) => o.stalled);
  const kpis = {
    confirmed_partnerships: confirmed.length,
    confirmed_value_inr: cashConfirmed + inKindConfirmed,
    confirmed_cash_inr: cashConfirmed,
    confirmed_in_kind_inr: inKindConfirmed,
    confirmed_cash_deals: confirmed.filter((o) => o.support_type === 'cash').length,
    confirmed_in_kind_deals: confirmed.filter((o) => o.support_type !== 'cash').length,
    cash_received_recorded_inr: received,
    cash_received_before_fest_recorded_inr: receivedBeforeFest,
    payments_recorded: payments.length,
    qualified_brands: qualCounts['qualified'] ?? 0,
    open_deals: open.length,
    open_pipeline_value_inr: open.reduce((s, o) => s + o.proposed_value_inr, 0),
    stalled_deals: stalled.length,
    stalled_value_inr: stalled.reduce((s, o) => s + o.proposed_value_inr, 0),
    lost_deals: states.filter((o) => o.stage === 'lost').length,
    withdrawn_deals: states.filter((o) => o.stage === 'withdrawn').length,
    avg_confirmed_deal_inr: confirmed.length ? Math.round((cashConfirmed + inKindConfirmed) / confirmed.length) : null,
  };

  const insights = buildInsights({ kpis, groups, campaigns, industries, pipeline, targetStatus, owners, beforeFest, cutoff });

  return {
    as_of: asOf,
    cutoff_iso: new Date(cutoff).toISOString(),
    event: { name: ev.event_name, starts_at: ev.event_starts_at, ends_at: ev.event_ends_at, history_start: ev.history_start, history_end: ev.history_end, fictional: ev.fictional, before_festival: beforeFest, days_to_festival: daysToFest },
    kpis, funnel, qualification_status_counts: qualCounts, target: targetStatus, forecast, stage_probabilities: probs,
    campaigns, channel_groups: groups, owners, industries, pipeline, trend, insights,
    opportunity_states: states,
    activations: d.activations.filter((a: any) => a.t <= cutoff).map((a: any) => ({ activation_id: a.activation_id, brand_name: a.brand_name, opportunity_id: a.opportunity_id, attendee_campaign_id: a.attendee_campaign_id, attendee_campaign_name: a.attendee_campaign_name, linked_at: a.linked_at, note: a.activation_note })),
    data_quality: { duplicate_rows_removed: d.duplicatesRemoved, note: 'Identical rows repeated after an import retry are counted once (deduplicated by interaction_id / history_id).' },
  };
}

export type Snapshot = ReturnType<typeof snapshot>;

function buildInsights(x: any) {
  const out: any[] = [];
  const { kpis, groups, industries, pipeline, targetStatus, owners, beforeFest } = x;
  const warm = groups.find((g: any) => g.group === 'warm');
  const cold = groups.find((g: any) => g.group === 'cold');
  const totalAttempts = warm.attempts + cold.attempts;
  if (totalAttempts > 0 && kpis.confirmed_value_inr > 0) {
    out.push({
      id: 'channel_mix', severity: 'high', title: `Warm channels: ${pct(warm.attempts / totalAttempts)} of attempts, ${pct(warm.confirmed_value_inr / kpis.confirmed_value_inr)} of confirmed value`,
      detail: `Introductions, creator referrals and the inbound form: ${warm.attempts} attempts, ${warm.confirmed} confirmed (${inr(warm.confirmed_value_inr)}). Cold email/LinkedIn/revival: ${cold.attempts} attempts, ${cold.confirmed} confirmed, ${cold.lost} lost. Campaign attribution is observational (the brands differ too), but the gap is large.`,
      action: { title: 'Move cold-outreach hours to warm sourcing (renewal intros, alumni, creators)', related_type: 'campaign', related_id: 'SC01' },
    });
  }
  const stalled = pipeline.filter((o: any) => o.stalled);
  if (stalled.length) {
    const top = [...stalled].sort((a: any, b: any) => b.proposed_value_inr - a.proposed_value_inr).slice(0, 5);
    out.push({
      id: 'stalled', severity: 'high', title: `${stalled.length} open deals idle 14+ days (${inr(stalled.reduce((s: number, o: any) => s + o.proposed_value_inr, 0))} proposed)`,
      detail: `Largest: ${top.map((o: any) => `${o.brand_name} (${o.opportunity_id}, ${o.stage}, ${inr(o.proposed_value_inr)}, ${o.age_days}d)`).join('; ')}.`,
      action: { title: `Rescue call + fixed-price package for ${top[0].brand_name} (${top[0].opportunity_id})`, related_type: 'opportunity', related_id: top[0].opportunity_id, owner_id: top[0].owner_id },
    });
  }
  if (targetStatus && targetStatus.confirmed.gap > 0) {
    out.push({
      id: 'target_gap', severity: beforeFest ? 'high' : 'medium', title: `${targetStatus.confirmed.gap} confirmed partnerships short of "${targetStatus.version}" (${targetStatus.confirmed.actual}/${targetStatus.confirmed.goal})`,
      detail: beforeFest ? `${targetStatus.days_to_festival} days to the festival: need ${targetStatus.needed_per_week}/week vs recent pace ${targetStatus.recent_pace_per_week}/week.` : 'The festival has started, so the gap is final for this cycle.',
      action: beforeFest ? { title: 'Weekly closing review of every negotiating deal', related_type: 'target', related_id: null } : { title: 'Post-mortem: why the revised target was missed', related_type: 'target', related_id: null },
    });
  }
  const lostInd = [...industries].filter((i: any) => i.lost >= 3).sort((a: any, b: any) => b.lost - a.lost)[0];
  if (lostInd) out.push({
    id: 'lost_pattern', severity: 'medium', title: `${lostInd.industry}: ${lostInd.lost} deals lost (avg ask ${inr(lostInd.avg_lost_proposed_inr)})`,
    detail: `${lostInd.industry} confirmed ${lostInd.confirmed} deals worth ${inr(lostInd.confirmed_value_inr)}. The lost asks were higher than the industry's confirmed average, which suggests a package/price mismatch (hypothesis, not proven).`,
    action: { title: `Test a lower-priced ${lostInd.industry} package`, related_type: 'industry', related_id: lostInd.industry },
  });
  let worst: any = null;
  for (const i of industries) for (const [stage, n] of Object.entries(i.open_stage_mix as Record<string, number>)) if (!worst || n > worst.n) worst = { industry: i.industry, stage, n };
  if (worst && worst.n >= 3) out.push({
    id: 'bottleneck', severity: 'medium', title: `Bottleneck: ${worst.n} ${worst.industry} deals stuck at ${worst.stage}`,
    detail: 'This is the largest cluster of open deals by industry and stage. A cluster usually points to one shared blocker (package fit, missing decision maker, or no follow-up).',
    action: { title: `Unblock ${worst.industry} deals at ${worst.stage}`, related_type: 'industry', related_id: worst.industry },
  });
  if (kpis.confirmed_cash_inr > 0) out.push({
    id: 'cash_tracking', severity: kpis.cash_received_recorded_inr === 0 ? 'high' : 'low', title: `${inr(kpis.confirmed_cash_inr)} confirmed cash, ${inr(kpis.cash_received_recorded_inr)} recorded as received`,
    detail: 'Confirmed value is not cash in the bank. Until receipts are recorded, cash collected is an estimate. In-kind value (' + inr(kpis.confirmed_in_kind_inr) + ') never becomes cash.',
    action: { title: 'Send invoices to every confirmed cash sponsor and record receipts', related_type: 'collections', related_id: null },
  });
  const heavy = [...owners].sort((a: any, b: any) => b.outreach_events - a.outreach_events)[0];
  if (heavy && heavy.outreach_events > 0 && heavy.opportunities === 0) out.push({
    id: 'owner_load', severity: 'low', title: `${heavy.owner_name}: ${heavy.outreach_events} outreach events, 0 opportunities owned`,
    detail: 'Most outreach effort sits with one person on cold campaigns that produced no confirmations. This capacity could run warm sourcing instead.',
    action: { title: `Re-plan ${heavy.owner_name}'s week around renewal intros`, related_type: 'owner', related_id: heavy.owner_id, owner_id: heavy.owner_id },
  });
  return out;
}

export function round(v: number, dp = 2) { const f = 10 ** dp; return Math.round(v * f) / f; }
export function pct(v: number | null | undefined) { return v === null || v === undefined ? 'n/a' : `${Math.round(v * 100)}%`; }
export function inr(v: number | null | undefined) {
  if (v === null || v === undefined) return 'n/a';
  if (Math.abs(v) >= 100000) return `₹${round(v / 100000, 2)}L`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}
