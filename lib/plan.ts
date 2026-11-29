// Next-edition target model (Slide 1 of the strategy). Same numbers in the app and the slides.
import { assumptionValue, type Data, snapshot, latestDataDate, round } from './engine';

type Scenario = 'base' | 'stretch';

export function planScenario(d: Data, s: Scenario, override: Record<string, number> = {}) {
  const v = (k: string) => (k in override ? override[k] : assumptionValue(d, k, s));
  const seg = (key: string, label: string, prospects: number, meet: number, prop: number, sign: number, deal: number) => {
    const conversations = prospects * meet;
    const proposals = conversations * prop;
    const signed = proposals * sign;
    return { key, label, prospects, conversations: round(conversations, 1), proposals: round(proposals, 1), signed: round(signed, 1), avg_deal_inr: deal, signed_value_inr: Math.round(signed * deal), rates: { meeting: meet, proposal: prop, sign } };
  };
  const segments = [
    seg('renewals', '2025 sponsors renewing', v('ren_prospects'), v('ren_meeting_rate'), v('ren_proposal_rate'), v('ren_sign_rate'), v('ren_avg_deal')),
    seg('warm', 'Warm new (intros, creators, inbound)', v('warm_prospects'), v('warm_meeting_rate'), v('warm_proposal_rate'), v('warm_sign_rate'), v('warm_avg_deal')),
    seg('revive', 'Revived 2025 stalled deals', v('rev_prospects'), v('rev_meeting_rate'), v('rev_proposal_rate'), v('rev_sign_rate'), v('rev_avg_deal')),
  ];
  segments.push(seg('title', 'Title / anchor sponsor', v('title_prospects'), v('title_meeting_rate'), v('title_proposal_rate'), v('title_sign_rate'), v('title_value')));
  const signedDeals = segments.reduce((a, x) => a + x.signed, 0);
  const signedValue = segments.reduce((a, x) => a + x.signed_value_inr, 0);
  const cashSigned = signedValue * v('cash_share');
  const collected = cashSigned * v('plan_collection_rate');
  const proposals = segments.reduce((a, x) => a + x.proposals, 0);
  const capacity = v('deal_owners') * v('proposals_per_owner');
  return {
    scenario: s, segments,
    totals: { prospects: segments.reduce((a, x) => a + x.prospects, 0), conversations: round(segments.reduce((a, x) => a + x.conversations, 0), 1), proposals: round(proposals, 1), signed_deals: round(signedDeals, 1), signed_value_inr: Math.round(signedValue), cash_signed_inr: Math.round(cashSigned), cash_collected_before_fest_inr: Math.round(collected) },
    capacity: { proposals_needed: round(proposals, 1), proposals_capacity: capacity, utilisation: round(proposals / capacity, 2), ok: proposals <= capacity },
  };
}

export function planModel(d: Data) {
  const base = planScenario(d, 'base');
  const stretch = planScenario(d, 'stretch');
  const s = snapshot(d, latestDataDate(d));
  const sensitivity = d.assumptions
    .filter((a: any) => a.group_name.startsWith('plan_') && a.base !== null && a.base !== 0)
    .map((a: any) => {
      const up = planScenario(d, 'base', { [a.key]: a.base * 1.1 }).totals.cash_collected_before_fest_inr;
      const down = planScenario(d, 'base', { [a.key]: a.base * 0.9 }).totals.cash_collected_before_fest_inr;
      return { key: a.key, label: a.label, kind: a.kind, impact_of_10pct_inr: Math.round((up - down) / 2) };
    })
    .sort((x: any, y: any) => y.impact_of_10pct_inr - x.impact_of_10pct_inr)
    .slice(0, 6);
  return {
    baseline_2025: {
      as_of: s.as_of, confirmed_partnerships: s.kpis.confirmed_partnerships, confirmed_value_inr: s.kpis.confirmed_value_inr, confirmed_cash_inr: s.kpis.confirmed_cash_inr, confirmed_in_kind_inr: s.kpis.confirmed_in_kind_inr,
      cash_received_recorded_inr: s.kpis.cash_received_recorded_inr, note: 'Source data has no receipts, so 2025 cash actually collected is unknown; 2025 confirmed cash is the upper bound.',
    },
    base, stretch, sensitivity,
    assumptions: d.assumptions.filter((a: any) => a.group_name.startsWith('plan_')).map((a: any) => ({ key: a.key, label: a.label, base: a.base, stretch: a.stretch, unit: a.unit, kind: a.kind, evidence: a.evidence, group: a.group_name })),
  };
}
