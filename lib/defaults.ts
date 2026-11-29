// Default planning values. Every value is tagged:
//  kind 'fact'      -> computed from the provided CampusFest 2025 sponsor dataset
//  kind 'benchmark' -> taken from a cited external source
//  kind 'assumption'-> our planning judgement (not in the source data); editable in the app
export type AssumptionDef = { key: string; label: string; base: number; stretch?: number | null; unit: string; kind: 'fact' | 'benchmark' | 'assumption'; evidence: string; group: string; sort: number };

export const DEFAULT_CAMPAIGN_BUDGETS: Record<string, number> = {
  // Planning assumption (INR for the whole 2025 cycle). The source dataset contains no spend data.
  SC01: 15000, // Brand Discovery Email: email tool + list research
  SC02: 10000, // Warm Partner Introductions: alumni/partner meetings
  SC03: 12000, // Brand Leader LinkedIn: premium seats
  SC04: 6000, // Partner Interest Form: form, brochure, landing page
  SC05: 20000, // Creator Network Referrals: creator thank-you fees
  SC06: 5000, // Past Conversation Revival: email follow-ups
};

export const DEFAULT_ASSUMPTIONS: AssumptionDef[] = [
  // ---- Operating assumptions used by the live dashboard forecast ----
  { key: 'collection_rate', label: 'Share of confirmed cash received before the festival', base: 0.8, unit: 'ratio', kind: 'assumption', group: 'operating', sort: 1,
    evidence: 'Source data has no bank receipts ("confirmed value is not proof of bank receipt"). Sponsors can prefer paying after the fest (Business Standard, 2008: an NLSIU organiser said sponsors wanted to pay two weeks after the fest). Replace with real receipts in Pipeline > Record payment.' },
  { key: 'stall_days', label: 'Days without a stage change before a deal counts as stalled', base: 14, unit: 'days', kind: 'assumption', group: 'operating', sort: 2,
    evidence: 'Fact: 2025 confirmed deals moved from opportunity creation to confirmation in a median of 10 days (max 13). 14+ idle days is outside the normal cycle.' },
  { key: 'stall_discount', label: 'Win-probability multiplier for stalled deals', base: 0.5, unit: 'ratio', kind: 'assumption', group: 'operating', sort: 3,
    evidence: 'Judgement: stalled deals are less likely to close; halving their empirical stage probability is a conservative haircut.' },

  // ---- Next-edition target model (Slide 1). base = realistic, stretch = ambitious ----
  { key: 'ren_prospects', label: 'Renewals: 2025 sponsors to re-approach', base: 24, stretch: 24, unit: 'brands', kind: 'fact', group: 'plan_renewals', sort: 10,
    evidence: 'Fact: 24 opportunities were partner_confirmed at the end of the 2025 cycle (one brand each).' },
  { key: 'ren_meeting_rate', label: 'Renewals: share that take a renewal meeting', base: 0.85, stretch: 0.95, unit: 'ratio', kind: 'assumption', group: 'plan_renewals', sort: 11,
    evidence: 'Judgement: existing sponsors already know the fest. No renewal data exists in the 2025 source.' },
  { key: 'ren_proposal_rate', label: 'Renewals: meetings that get a proposal', base: 0.9, stretch: 0.95, unit: 'ratio', kind: 'assumption', group: 'plan_renewals', sort: 12, evidence: 'Judgement.' },
  { key: 'ren_sign_rate', label: 'Renewals: proposals that sign', base: 0.55, stretch: 0.7, unit: 'ratio', kind: 'assumption', group: 'plan_renewals', sort: 13,
    evidence: 'Judgement, deliberately below the 2025 warm-channel close rate (96%) because budgets and brand priorities change year to year.' },
  { key: 'ren_avg_deal', label: 'Renewals: average deal (INR)', base: 93333, stretch: 110000, unit: 'INR', kind: 'fact', group: 'plan_renewals', sort: 14,
    evidence: 'Base = fact: 2025 average confirmed value (22.4L / 24). Stretch = assumption: +18% upsell backed by a post-fest proof-of-value report.' },

  { key: 'warm_prospects', label: 'Warm new: brands sourced via intros, creator referrals and inbound form', base: 88, stretch: 110, unit: 'brands', kind: 'assumption', group: 'plan_warm', sort: 20,
    evidence: 'Fact: 44 brands came through warm channels in 2025 using only 48 of 370 source attempts (13%). Assumption: redirecting cold-outreach capacity doubles (base) or 2.5x (stretch) warm sourcing.' },
  { key: 'warm_meeting_rate', label: 'Warm new: share reaching a meeting', base: 0.75, stretch: 0.8, unit: 'ratio', kind: 'fact', group: 'plan_warm', sort: 21,
    evidence: 'Fact 2025: 36 of 44 warm brands held a meeting (82%). Haircut for scaling volume.' },
  { key: 'warm_proposal_rate', label: 'Warm new: meetings that get a proposal', base: 0.6, stretch: 0.65, unit: 'ratio', kind: 'fact', group: 'plan_warm', sort: 22,
    evidence: 'Fact 2025: 25 warm opportunities reached proposal from 36 meeting brands (69%). Haircut for scaling.' },
  { key: 'warm_sign_rate', label: 'Warm new: proposals that sign', base: 0.75, stretch: 0.8, unit: 'ratio', kind: 'fact', group: 'plan_warm', sort: 23,
    evidence: 'Fact 2025: 24 of 25 warm proposals signed (96%). Heavy haircut: lower-quality leads as volume grows.' },
  { key: 'warm_avg_deal', label: 'Warm new: average deal (INR)', base: 93333, stretch: 100000, unit: 'INR', kind: 'fact', group: 'plan_warm', sort: 24,
    evidence: 'Base = fact (2025 average confirmed deal). Stretch = assumption: fixed tiered packages lift the average by ~7%.' },

  { key: 'rev_prospects', label: 'Revive: 2025 deals that stalled', base: 26, stretch: 26, unit: 'deals', kind: 'fact', group: 'plan_revive', sort: 30,
    evidence: 'Fact: 26 opportunities were still open (none moved in the last 12+ days) when the 2025 fest began.' },
  { key: 'rev_meeting_rate', label: 'Revive: share re-engaged in a meeting', base: 0.5, stretch: 0.6, unit: 'ratio', kind: 'assumption', group: 'plan_revive', sort: 31, evidence: 'Judgement.' },
  { key: 'rev_proposal_rate', label: 'Revive: meetings that get a fixed-price package', base: 0.8, stretch: 0.85, unit: 'ratio', kind: 'assumption', group: 'plan_revive', sort: 32, evidence: 'Judgement.' },
  { key: 'rev_sign_rate', label: 'Revive: packages that sign', base: 0.4, stretch: 0.5, unit: 'ratio', kind: 'assumption', group: 'plan_revive', sort: 33,
    evidence: 'Judgement; 2025 cold-sourced deals closed 0 of 33, so this must be proven early (see Slide 3 thresholds).' },
  { key: 'rev_avg_deal', label: 'Revive: average deal (INR)', base: 55385, stretch: 60000, unit: 'INR', kind: 'fact', group: 'plan_revive', sort: 34,
    evidence: 'Fact: average proposed value of the 26 stalled 2025 deals (14.4L / 26).' },

  { key: 'title_prospects', label: 'Title tier: anchor brands pitched', base: 0, stretch: 8, unit: 'brands', kind: 'assumption', group: 'plan_title', sort: 40,
    evidence: 'Not counted in base. Stretch: a shortlist of 8 large consumer brands, pitched by the fest lead.' },
  { key: 'title_meeting_rate', label: 'Title tier: share that take a meeting', base: 0.5, stretch: 0.5, unit: 'ratio', kind: 'assumption', group: 'plan_title', sort: 41, evidence: 'Judgement.' },
  { key: 'title_proposal_rate', label: 'Title tier: meetings that get a proposal', base: 0.5, stretch: 0.5, unit: 'ratio', kind: 'assumption', group: 'plan_title', sort: 42, evidence: 'Judgement.' },
  { key: 'title_sign_rate', label: 'Title tier: proposals that sign', base: 0.5, stretch: 0.5, unit: 'ratio', kind: 'assumption', group: 'plan_title', sort: 43, evidence: 'Judgement: 8 pitched -> 4 meetings -> 2 proposals -> 1 signed.' },
  { key: 'title_value', label: 'Title tier: deal value (INR)', base: 500000, stretch: 500000, unit: 'INR', kind: 'assumption', group: 'plan_title', sort: 44,
    evidence: 'Assumption: 2.5x the largest 2025 deal (2.0L). Benchmark: Rendezvous (IIT Delhi) title sponsorship was ~Rs 20 lakh in 2007 (Business Standard).' },

  { key: 'cash_share', label: 'Cash share of signed value (rest is in-kind)', base: 0.89, stretch: 0.95, unit: 'ratio', kind: 'fact', group: 'plan_cash', sort: 50,
    evidence: 'Fact 2025: 20.0L of 22.4L confirmed value was cash (89%). Stretch assumes in-kind is only accepted on top of a cash fee.' },
  { key: 'plan_collection_rate', label: 'Signed cash received before the festival', base: 0.8, stretch: 0.9, unit: 'ratio', kind: 'assumption', group: 'plan_cash', sort: 51,
    evidence: 'Assumption (no receipts in source). Stretch relies on 50% advance at signing and balance due 7 days before the fest.' },
  { key: 'deal_owners', label: 'People who can own deals', base: 4, stretch: 4, unit: 'people', kind: 'fact', group: 'plan_capacity', sort: 60,
    evidence: 'Fact: 4 team members appear as owners in 2025 (T01, T02, T03, T05).' },
  { key: 'proposals_per_owner', label: 'Max proposals one owner can run in a cycle', base: 20, stretch: 25, unit: 'proposals', kind: 'fact', group: 'plan_capacity', sort: 61,
    evidence: 'Fact 2025: 46 opportunities reached proposal across 3 deal owners (~15 each). Assumption: 20 (base) / 25 (stretch) with templates and fixed packages.' },
];
