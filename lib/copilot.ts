// Growth Copilot: Gemini function-calling over the live database.
// Numbers come only from tools (engine, read-only SQL, calculator). Writes are proposals
// that the user must confirm in the UI before anything is saved.
import { pool, q } from './db';
import { loadData, snapshot, latestDataDate, type Data, OPEN_STAGES, STAGES, inr } from './engine';
import { planModel, planScenario } from './plan';
import { calculate } from './calc';

const T = { S: 'STRING', N: 'NUMBER', I: 'INTEGER', B: 'BOOLEAN', A: 'ARRAY', O: 'OBJECT' } as const;
const asOfParam = { type: T.S, description: 'Optional as-of date YYYY-MM-DD (end of that day, India time). Omit to use the date selected in the app.' };

export const TOOL_DECLARATIONS = [
  { name: 'get_overview', description: 'Headline KPIs at a date: funnel (brands reached -> replies -> meetings -> qualified -> opportunities -> proposals -> confirmed), targets vs actuals, confirmed value split cash/in-kind, recorded receipts, open/stalled pipeline, forecast with its assumptions, data-quality notes.', parameters: { type: T.O, properties: { as_of: asOfParam } } },
  { name: 'get_campaign_performance', description: 'Per sponsor-acquisition campaign metrics: attempts, brands reached, replies, positive replies, meetings, opt-outs, qualified brands, opportunities, proposals, confirmed, confirmed value, lost, open pipeline, win rate, budget (planning assumption), cost per confirmed, health status (scale / fix_or_stop / watch / too_early) with the threshold reason. Also warm vs cold channel group totals.', parameters: { type: T.O, properties: { as_of: asOfParam, campaign: { type: T.S, description: 'Optional campaign id (e.g. SC02) or name fragment' } } } },
  { name: 'get_pipeline', description: 'Opportunities at a date with stage, proposed/confirmed value, owner, campaign, industry, days since last stage change, stalled flag, empirical win probability and expected value. Filters are optional.', parameters: { type: T.O, properties: { as_of: asOfParam, stage: { type: T.S, description: 'One of prospecting, contacted, proposal_sent, negotiating, partner_confirmed, lost, withdrawn, open (all open stages)' }, owner: { type: T.S, description: 'Owner name fragment' }, industry: { type: T.S }, campaign: { type: T.S, description: 'Campaign id or name fragment' }, stalled_only: { type: T.B }, opportunity_id: { type: T.S } } } },
  { name: 'get_breakdown', description: 'Grouped metrics by owner or industry, plus brand qualification status counts.', parameters: { type: T.O, properties: { as_of: asOfParam, dimension: { type: T.S, description: 'owner | industry | qualification' } }, required: ['dimension'] } },
  { name: 'get_trend', description: 'Weekly series up to the date: cumulative confirmed partnerships and value, qualified brands, goals in force, weekly outreach attempts, positive replies, meetings.', parameters: { type: T.O, properties: { as_of: asOfParam } } },
  { name: 'what_if', description: 'Scenario forecast WITHOUT saving anything: mark deals as won or lost, and/or change the collection-rate assumption, then compare projected confirmed partnerships, value and cash with the current forecast.', parameters: { type: T.O, properties: { as_of: asOfParam, win: { type: T.A, items: { type: T.S }, description: 'Opportunity ids assumed to confirm at their proposed value' }, lose: { type: T.A, items: { type: T.S }, description: 'Opportunity ids assumed lost' }, collection_rate: { type: T.N, description: 'Override share of confirmed cash received before the fest (0-1)' } } } },
  { name: 'get_plan_model', description: 'Next-edition sponsorship target model (base and stretch): segments renewals / warm new / revived stalled / title tier with prospects -> conversations -> proposals -> signed -> cash collected, every assumption with its kind (fact, benchmark, assumption) and evidence, team capacity check, and the assumptions that move the target most.' },
  { name: 'list_tasks', description: 'Tasks in the management tool with owner, due date, status, priority and what they relate to.', parameters: { type: T.O, properties: { status: { type: T.S, description: 'todo | in_progress | done | open (not done)' }, owner: { type: T.S } } } },
  { name: 'run_sql', description: 'Run ONE read-only PostgreSQL SELECT against the live database for questions the other tools do not cover. Use the v_* views (deduplicated) and opp_state_asof(ts)/qual_state_asof(ts)/targets_asof(ts) for point-in-time states. Max 200 rows returned.', parameters: { type: T.O, properties: { sql: { type: T.S } }, required: ['sql'] } },
  { name: 'calculate', description: 'Evaluate arithmetic exactly (use for every computed number you state that no tool returned directly). Supports + - * / ^ % ( ) round(x,dp) min max abs sqrt sum avg. Use plain numbers without commas.', parameters: { type: T.O, properties: { expression: { type: T.S } }, required: ['expression'] } },
  { name: 'propose_task', description: 'Propose a task for the management tool. NOT saved until the user clicks Confirm in the chat.', parameters: { type: T.O, properties: { title: { type: T.S }, description: { type: T.S }, owner_name: { type: T.S, description: 'Team member name (must exist)' }, due_date: { type: T.S, description: 'YYYY-MM-DD' }, priority: { type: T.S, description: 'high | medium | low' }, related_type: { type: T.S, description: 'opportunity | campaign | brand | industry | target | collections | owner' }, related_id: { type: T.S } }, required: ['title', 'owner_name'] } },
  { name: 'propose_opportunity_update', description: 'Propose changing an opportunity (stage, proposed value, confirmed value, owner). NOT saved until the user confirms. Recorded as a new history version at the selected as-of date.', parameters: { type: T.O, properties: { opportunity_id: { type: T.S }, stage: { type: T.S }, proposed_value_inr: { type: T.N }, confirmed_value_inr: { type: T.N }, owner_name: { type: T.S }, note: { type: T.S } }, required: ['opportunity_id'] } },
  { name: 'propose_campaign_update', description: 'Propose changing a sponsor campaign status (active | paused | stopped), budget (planning assumption, INR), owner or notes. NOT saved until the user confirms.', parameters: { type: T.O, properties: { campaign_id: { type: T.S }, status: { type: T.S }, budget_inr: { type: T.N }, owner_name: { type: T.S }, notes: { type: T.S } }, required: ['campaign_id'] } },
];

const BLOCKED = /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|do|execute|prepare|vacuum|lock|listen|notify|set|reset|discard|refresh|comment|security|pg_sleep|pg_terminate_backend|pg_cancel_backend|pg_read_file|pg_read_binary_file|pg_ls_dir|lo_import|lo_export|dblink|set_config)\b/i;

export async function runReadOnlySql(sql: string) {
  const clean = sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/;\s*$/, '');
  if (!/^(select|with)\b/i.test(clean)) throw new Error('Only a single SELECT (or WITH ... SELECT) query is allowed.');
  if (clean.includes(';')) throw new Error('Only one statement is allowed.');
  if (BLOCKED.test(clean.replace(/'[^']*'/g, "''"))) throw new Error('Query contains a blocked keyword; only read-only SELECT queries are allowed.');
  const c = await pool().connect();
  try {
    await c.query('begin read only');
    await c.query("set local statement_timeout = '5s'");
    const r = await c.query(`select * from (${clean}) as _q limit 201`);
    await c.query('rollback');
    return { row_count: Math.min(r.rows.length, 200), truncated: r.rows.length > 200, rows: r.rows.slice(0, 200) };
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

type Ctx = { data: Data; asOf: string; proposals: any[] };

const like = (a: string | null | undefined, b: string) => (a ?? '').toLowerCase().includes(b.toLowerCase());
const validDate = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

function pickCampaign(s: any, key?: string) {
  if (!key) return s.campaigns;
  return s.campaigns.filter((c: any) => c.sponsor_campaign_id.toLowerCase() === key.toLowerCase() || like(c.campaign_name, key));
}

export async function executeTool(name: string, args: any, ctx: Ctx): Promise<any> {
  const asOf = validDate(args?.as_of) ?? ctx.asOf;
  const snap = () => snapshot(ctx.data, asOf);
  switch (name) {
    case 'get_overview': {
      const s = snap();
      const { history: _h, ...target } = (s.target ?? {}) as any;
      return { as_of: s.as_of, event: s.event, kpis: s.kpis, funnel: s.funnel.map((f: any) => ({ step: f.label, value: f.value, unit: f.unit })), target: s.target ? target : null, target_versions: s.target?.history ?? [], forecast: s.forecast, qualification_status_counts: s.qualification_status_counts, insights: s.insights.map((i: any) => i.title), data_quality: s.data_quality,
        caveats: ['confirmed_value_inr is a reported partnership value, not cash received', 'in-kind value is not cash', 'positive replies and meetings do not imply qualification', 'campaign attribution is observational (no causal uplift)', 'cash collected is only known from recorded payments; anything else is an estimate using the collection-rate assumption'] };
    }
    case 'get_campaign_performance': {
      const s = snap();
      return { as_of: s.as_of, campaigns: pickCampaign(s, args?.campaign), channel_groups: s.channel_groups, notes: ['budget_inr values are planning assumptions (the source data has no spend)', 'qualified_brands counts brands whose latest qualification is qualified and sourced from this campaign', 'health thresholds: scale = 3+ confirmed and win rate >= 60%; fix_or_stop = 30+ attempts and 0 confirmed; too_early = <10 attempts and <3 deals'] };
    }
    case 'get_pipeline': {
      const s = snap();
      const { oppStates } = await import('./engine');
      const all = oppStates(ctx.data, new Date(s.cutoff_iso).getTime());
      const pipe = new Map(s.pipeline.map((o: any) => [o.opportunity_id, o]));
      let rows: any[] = all.map((o) => ({ ...o, ...(pipe.get(o.opportunity_id) ?? {}) }));
      if (args?.opportunity_id) rows = rows.filter((o) => o.opportunity_id.toLowerCase() === String(args.opportunity_id).toLowerCase());
      if (args?.stage) rows = args.stage === 'open' ? rows.filter((o) => OPEN_STAGES.includes(o.stage)) : rows.filter((o) => o.stage === args.stage);
      if (args?.owner) rows = rows.filter((o) => like(o.owner_name, args.owner));
      if (args?.industry) rows = rows.filter((o) => like(o.industry, args.industry));
      if (args?.campaign) rows = rows.filter((o) => o.sponsor_campaign_id.toLowerCase() === String(args.campaign).toLowerCase() || like(o.campaign_name, args.campaign));
      if (args?.stalled_only) rows = rows.filter((o) => o.stalled);
      return { as_of: s.as_of, count: rows.length, total_proposed_inr: rows.reduce((a, o) => a + o.proposed_value_inr, 0), total_confirmed_inr: rows.reduce((a, o) => a + o.confirmed_value_inr, 0),
        rows_shown: Math.min(rows.length, 60),
        rows: rows.slice(0, 60).map((o) => ({ id: o.opportunity_id, brand: o.brand_name, industry: o.industry, stage: o.stage, type: o.support_type, proposed_inr: o.proposed_value_inr, confirmed_inr: o.confirmed_value_inr, paid_inr: o.paid_inr, owner: o.owner_name, campaign: o.sponsor_campaign_id, group: o.channel_group, last_change: new Date(o.last_change_ms + 19800000).toISOString().slice(0, 10), idle_days: o.age_days ?? null, stalled: o.stalled ?? null, p_win: o.win_probability ?? null })),
        note: 'p_win = empirical P(confirm | stage, channel group) from deals closed by as_of, x stall discount for stalled deals; 0 after the festival starts.' };
    }
    case 'get_breakdown': {
      const s = snap();
      const dim = String(args?.dimension ?? '').toLowerCase();
      if (dim.startsWith('owner')) return { as_of: s.as_of, owners: s.owners };
      if (dim.startsWith('ind')) return { as_of: s.as_of, industries: s.industries };
      if (dim.startsWith('qual')) return { as_of: s.as_of, qualification_status_counts: s.qualification_status_counts };
      return { error: 'dimension must be owner, industry or qualification. For anything else use run_sql.' };
    }
    case 'get_trend': {
      const s = snap();
      return { as_of: s.as_of, weeks: s.trend };
    }
    case 'what_if': {
      const s = snap();
      const win = new Set<string>((args?.win ?? []).map((x: string) => x.toUpperCase()));
      const lose = new Set<string>((args?.lose ?? []).map((x: string) => x.toUpperCase()));
      const rate = typeof args?.collection_rate === 'number' ? args.collection_rate : s.forecast.assumptions_used.collection_rate;
      const { oppStates } = await import('./engine');
      const all = oppStates(ctx.data, new Date(s.cutoff_iso).getTime());
      const unknown = [...win, ...lose].filter((id) => !all.find((o) => o.opportunity_id === id));
      let confirmed = 0, value = 0, cash = 0, expDeals = 0, expCash = 0, expValue = 0;
      const pipe = new Map(s.pipeline.map((o: any) => [o.opportunity_id, o]));
      for (const o of all) {
        let stage = o.stage, cv = o.confirmed_value_inr;
        if (win.has(o.opportunity_id)) { stage = 'partner_confirmed'; cv = o.confirmed_value_inr || o.proposed_value_inr; }
        if (lose.has(o.opportunity_id)) { stage = 'lost'; cv = 0; }
        if (stage === 'partner_confirmed') { confirmed++; value += cv; if (o.support_type === 'cash') cash += cv; }
        else if (OPEN_STAGES.includes(stage) && s.event.before_festival) {
          const p = (pipe.get(o.opportunity_id) as any)?.win_probability ?? 0;
          expDeals += p; expValue += p * o.proposed_value_inr; if (o.support_type === 'cash') expCash += p * o.proposed_value_inr;
        }
      }
      const received = s.kpis.cash_received_before_fest_recorded_inr;
      const scenario = { projected_confirmed_partnerships: Math.round((confirmed + expDeals) * 10) / 10, projected_confirmed_value_inr: Math.round(value + expValue), projected_cash_signed_inr: Math.round(cash + expCash), estimated_cash_collected_before_fest_inr: Math.round(received + Math.max(0, cash + expCash - received) * rate) };
      const current = { projected_confirmed_partnerships: s.forecast.projected_confirmed_partnerships, projected_confirmed_value_inr: s.forecast.projected_confirmed_value_inr, projected_cash_signed_inr: s.forecast.projected_cash_signed_inr, estimated_cash_collected_before_fest_inr: s.forecast.estimated_cash_collected_before_fest_inr };
      return { as_of: s.as_of, saved: false, unknown_ids: unknown, assumptions: { collection_rate: rate, note: 'collection rate is an assumption; win/lose are hypothetical' }, current, scenario,
        delta: Object.fromEntries(Object.keys(scenario).map((k) => [k, Math.round(((scenario as any)[k] - (current as any)[k]) * 10) / 10])) };
    }
    case 'get_plan_model': { const pm: any = planModel(ctx.data); return { ...pm, assumptions: pm.assumptions.map((a: any) => ({ ...a, evidence: String(a.evidence ?? '').slice(0, 160) })), base: { totals: pm.base.totals, capacity: pm.base.capacity, segments: pm.base.segments.map((x: any) => ({ segment: x.label, prospects: x.prospects, conversations: x.conversations, proposals: x.proposals, signed: x.signed, avg_deal_inr: x.avg_deal_inr, signed_value_inr: x.signed_value_inr })) }, stretch: { totals: pm.stretch.totals, capacity: pm.stretch.capacity, segments: pm.stretch.segments.map((x: any) => ({ segment: x.label, prospects: x.prospects, conversations: x.conversations, proposals: x.proposals, signed: x.signed, avg_deal_inr: x.avg_deal_inr, signed_value_inr: x.signed_value_inr })) } }; }
    case 'list_tasks': {
      let rows = ctx.data.tasks as any[];
      if (args?.status) rows = args.status === 'open' ? rows.filter((t) => t.status !== 'done') : rows.filter((t) => t.status === args.status);
      if (args?.owner) rows = rows.filter((t) => like(t.owner_name, args.owner));
      return { count: rows.length, tasks: rows.slice(0, 60).map((t) => ({ task_id: t.task_id, title: t.title, owner: t.owner_name, due_date: t.due_date ? new Date(t.due_date).toISOString().slice(0, 10) : null, status: t.status, priority: t.priority, related: t.related_type ? `${t.related_type}:${t.related_id ?? ''}` : null, created_by: t.created_by })) };
    }
    case 'run_sql': return await runReadOnlySql(String(args?.sql ?? ''));
    case 'calculate': return { expression: args?.expression, result: calculate(String(args?.expression ?? '')) };
    case 'propose_task': {
      const owner = ctx.data.team.find((t: any) => like(t.owner_name, String(args?.owner_name ?? '')));
      if (!owner) return { error: `Unknown owner "${args?.owner_name}". Team: ${ctx.data.team.map((t: any) => t.owner_name).join(', ')}` };
      const p = { proposal_id: `P${ctx.proposals.length + 1}`, type: 'create_task', summary: `Create task "${args.title}" for ${owner.owner_name}${args.due_date ? ` due ${args.due_date}` : ''}`,
        payload: { title: String(args.title).slice(0, 200), description: args.description ?? '', owner_id: owner.owner_id, owner_name: owner.owner_name, due_date: validDate(args.due_date) ?? null, priority: ['high', 'medium', 'low'].includes(args.priority) ? args.priority : 'medium', related_type: args.related_type ?? null, related_id: args.related_id ?? null, created_by: 'copilot' } };
      ctx.proposals.push(p);
      return { status: 'awaiting_user_confirmation', proposal_id: p.proposal_id, note: 'Shown to the user with Confirm / Cancel. Nothing is saved until they confirm.' };
    }
    case 'propose_opportunity_update': {
      const id = String(args?.opportunity_id ?? '').toUpperCase();
      const o = ctx.data.opps.find((x: any) => x.opportunity_id === id);
      if (!o) return { error: `Unknown opportunity ${id}` };
      if (args.stage && !(STAGES as readonly string[]).includes(args.stage)) return { error: `Invalid stage. Use one of ${STAGES.join(', ')}` };
      let owner: any = null;
      if (args.owner_name) { owner = ctx.data.team.find((t: any) => like(t.owner_name, args.owner_name)); if (!owner) return { error: `Unknown owner ${args.owner_name}` }; }
      const changes: string[] = [];
      if (args.stage) changes.push(`stage → ${args.stage}`);
      if (typeof args.proposed_value_inr === 'number') changes.push(`proposed → ${inr(args.proposed_value_inr)}`);
      if (typeof args.confirmed_value_inr === 'number') changes.push(`confirmed → ${inr(args.confirmed_value_inr)}`);
      if (owner) changes.push(`owner → ${owner.owner_name}`);
      if (!changes.length) return { error: 'No change requested.' };
      const p = { proposal_id: `P${ctx.proposals.length + 1}`, type: 'update_opportunity', summary: `Update ${id} (${o.brand_name}): ${changes.join(', ')}`,
        payload: { opportunity_id: id, stage: args.stage ?? null, proposed_value_inr: args.proposed_value_inr ?? null, confirmed_value_inr: args.confirmed_value_inr ?? null, owner_id: owner?.owner_id ?? null, note: args.note ?? 'Proposed by Growth Copilot', as_of: ctx.asOf, actor: 'copilot' } };
      ctx.proposals.push(p);
      return { status: 'awaiting_user_confirmation', proposal_id: p.proposal_id, note: 'Nothing is saved until the user confirms.' };
    }
    case 'propose_campaign_update': {
      const key = String(args?.campaign_id ?? '');
      const c = ctx.data.campaigns.find((x: any) => x.sponsor_campaign_id.toLowerCase() === key.toLowerCase() || like(x.campaign_name, key));
      if (!c) return { error: `Unknown campaign ${key}` };
      if (args.status && !['active', 'paused', 'stopped'].includes(args.status)) return { error: 'status must be active, paused or stopped' };
      let owner: any = null;
      if (args.owner_name) { owner = ctx.data.team.find((t: any) => like(t.owner_name, args.owner_name)); if (!owner) return { error: `Unknown owner ${args.owner_name}` }; }
      const changes: string[] = [];
      if (args.status) changes.push(`status → ${args.status}`);
      if (typeof args.budget_inr === 'number') changes.push(`budget → ${inr(args.budget_inr)} (planning)`);
      if (owner) changes.push(`owner → ${owner.owner_name}`);
      if (args.notes) changes.push('notes updated');
      if (!changes.length) return { error: 'No change requested.' };
      const p = { proposal_id: `P${ctx.proposals.length + 1}`, type: 'update_campaign', summary: `Update ${c.sponsor_campaign_id} ${c.campaign_name}: ${changes.join(', ')}`,
        payload: { sponsor_campaign_id: c.sponsor_campaign_id, status: args.status ?? null, budget_inr: args.budget_inr ?? null, owner_id: owner?.owner_id ?? null, notes: args.notes ?? null, actor: 'copilot' } };
      ctx.proposals.push(p);
      return { status: 'awaiting_user_confirmation', proposal_id: p.proposal_id, note: 'Nothing is saved until the user confirms.' };
    }
    default: return { error: `Unknown tool ${name}` };
  }
}

export function systemPrompt(d: Data, asOf: string) {
  const team = d.team.map((t: any) => `${t.owner_name} (${t.owner_id})`).join(', ');
  const camps = d.campaigns.map((c: any) => `${c.sponsor_campaign_id} ${c.campaign_name} [${c.channel}]`).join('; ');
  return `You are the Growth Copilot inside the CampusFest Sponsor Growth Center. You help a festival sponsorship team understand performance, diagnose problems and decide what to do, using ONLY the live data behind this app.

CONTEXT
- Event: ${d.event.event_name} (fictional, synthetic data). Festival starts ${istStr(d.event.event_starts_at)}, ends ${istStr(d.event.event_ends_at)}. Source history ${istStr(d.event.history_start).slice(0, 10)} to ${istStr(d.event.history_end).slice(0, 10)}. Currency INR.
- Date selected in the app (default as-of): ${asOf} (end of day, Asia/Kolkata). Latest data date: ${latestDataDate(d)}.
- Goal of the team: maximise sponsorship CASH COLLECTED before the festival.
- Team: ${team}.
- Sponsor campaigns: ${camps}. Warm channels = introduction, web_inbound. Cold = email, linkedin.

HOW TO ANSWER
1. Every number you state must come from a tool result in this conversation (get_* tools, run_sql, or calculate). If a number you want is not in a tool result, get it with run_sql or calculate, or say you do not have it. Never do arithmetic in your head: use calculate for ratios, sums, differences and percentages. Never invent records, counts, names, dates or values.
2. Always say which as-of date your numbers refer to. If the user names a date, pass it as as_of. Point-in-time rule: later records must not leak into earlier dates.
3. Separate EVIDENCE (what the data shows, with record ids such as O012 or SC05 where useful) from ASSUMPTIONS (collection rate, stall threshold, budgets, plan-model inputs; they are labelled in tool results) and from your INTERPRETATION or hypotheses.
4. Know the limits of this data and say so plainly when a question cannot be answered: there are no bank receipts unless recorded in payments (confirmed value is NOT cash collected); in-kind value is not cash; campaign spend is a planning assumption, not actuals; positive replies or meetings do not mean a brand is qualified; activations link sponsors to attendee campaigns but say nothing about attendance uplift (the attendee dataset is not loaded here); there is no data on sponsor satisfaction, competitor fests, brand budgets, contract terms or reasons for losses beyond the recorded stage. When evidence is insufficient, say what data would be needed and offer the closest answer the data does support.
5. For recommendations: name the action, the owner, the evidence, the expected effect and the risk. Prefer actions that move cash before the festival.
6. To change anything (tasks, opportunity stage/value/owner, campaign status/budget), call the matching propose_* tool. Proposals are shown to the user with Confirm/Cancel buttons and are NOT saved until they confirm. Say so in one line. Never claim something was saved.
7. Use run_sql only when the other tools do not cover the question. Schema (PostgreSQL):
   brands(brand_id, brand_name, industry, owner_id, owner_name, created_at, source)
   contacts(contact_id, contact_name, job_title, brand_id, brand_name, created_at)
   sponsor_campaigns(sponsor_campaign_id, campaign_name, channel, objective, audience, owner_id, owner_name, planned_start_at, planned_end_at, status, budget_inr [planning assumption], notes)
   v_interactions(interaction_id, attempt_id, origin_interaction_id, brand_id, brand_name, contact_id, contact_name, sponsor_campaign_id, campaign_name, owner_id, channel, event_type [outreach_sent, delivered, replied, meeting_booked, meeting_held, opt_out, introduction_received, web_inbound], outcome [sent, delivered, positive, neutral, not_interested, wrong_contact, scheduled, attended, do_not_contact, introduced, interest_submitted], summary, occurred_at)
   v_qualification_history(history_id, brand_id, brand_name, qualification_status [unreviewed, engaged, qualified, unqualified, dormant], reason, sponsor_campaign_id, source_campaign_name, effective_at, recorded_at)
   opportunities(opportunity_id, opportunity_name, brand_id, brand_name, primary_contact_id, primary_contact_name, sponsor_campaign_id, originating_campaign_name, support_type [cash, in_kind], created_at)
   v_opportunity_history(history_id, opportunity_id, brand_id, brand_name, stage, proposed_value_inr, confirmed_value_inr, owner_id, owner_name, effective_at, note, source, recorded_at)
   opp_state_asof(cutoff timestamptz) -> latest stage per opportunity (+ support_type, sponsor_campaign_id, industry)
   qual_state_asof(cutoff timestamptz) -> latest qualification per brand; targets_asof(cutoff timestamptz) -> goals in force
   targets(effective_at, qualified_brands_goal, confirmed_partnerships_goal, target_version)
   activations(activation_id, brand_name, opportunity_id, attendee_campaign_id, attendee_campaign_name, activation_note, linked_at)
   payments(payment_id, opportunity_id, amount_inr, paid_at, note) -- recorded receipts only
   tasks(task_id, title, description, owner_id, owner_name, due_date, status, priority, related_type, related_id, created_by)
   team(owner_id, owner_name); assumptions(key, label, base, stretch, unit, kind, evidence, group_name)
   Use the v_* views (raw tables contain import-retry duplicates). For a date D use the cutoff 'D 23:59:59.999+05:30'. Attempts = distinct attempt_id of root events (outreach_sent, introduction_received, web_inbound). Count brands with count(distinct brand_id).
8. Style: concise and direct, like a sharp growth analyst. Lead with the answer, then the evidence (short bullets or a small table), then the recommended next step. Use INR in lakh (L) for large values. Answer follow-ups using the conversation so far.`;
}
function istStr(v: any) {
  const t = new Date(v).getTime() + 5.5 * 3600_000;
  return new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' IST';
}

// Model choice: Google retires model names over time (e.g. 2.5 models are closed to new keys), so the
// app asks the API which models this key can use and prefers the newest stable Flash model, then
// the Flash alias, then Flash-Lite. Model health (recent success / failure) is shared through Postgres.
const STATIC_FALLBACKS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];
declare global {
  var __geminiBad: Map<string, number> | undefined;
  var __geminiModels: { at: number; list: string[] } | undefined;
  var __geminiNoThinkCfg: Set<string> | undefined;
}
const noThink = () => (global.__geminiNoThinkCfg ??= new Set<string>());
const version = (n: string) => parseFloat(/^gemini-(\d+(?:\.\d+)?)-/.exec(n)?.[1] ?? '0');
const FRESH_MS = 20 * 60_000;

// Model health is shared by all serverless instances through Postgres, so a model that is
// overloaded or retired is skipped everywhere and the first working model is used straight away.
function badForMs(status: number | null, message: string) {
  if (status === 404) return 24 * 3600_000;
  if (status === 429) return /limit: 0|per day|PerDay/i.test(message) ? 60 * 60_000 : 2 * 60_000;
  if (status === 503 || status === 504) return 5 * 60_000;
  return 10 * 60_000;
}
async function recordHealth(model: string, ok: boolean, status: number | null = null, message = '') {
  try {
    await q(`insert into model_health (model, last_ok_at, bad_until, last_error, updated_at)
             values ($1, case when $2 then now() end, case when $2 then null else now() + make_interval(secs => $3::double precision) end, $4, now())
             on conflict (model) do update set last_ok_at = case when $2 then now() else model_health.last_ok_at end,
               bad_until = case when $2 then null else now() + make_interval(secs => $3::double precision) end, last_error = $4, updated_at = now()`,
      [model, ok, ok ? 0 : badForMs(status, message) / 1000, ok ? null : `${status ?? ''} ${message}`.slice(0, 200)]);
  } catch { /* health tracking is best-effort */ }
}
async function getHealth() {
  const m = new Map<string, { ok: number; bad: number }>();
  try {
    const rows = await q<any>('select model, extract(epoch from last_ok_at) * 1000 as ok, extract(epoch from bad_until) * 1000 as bad from model_health');
    for (const r of rows) m.set(r.model, { ok: Number(r.ok) || 0, bad: Number(r.bad) || 0 });
  } catch { /* ignore */ }
  return m;
}
async function probe(models: string[]) {
  const res = await Promise.all(models.map(async (m) => {
    const t0 = Date.now();
    try { await gemini(m, { contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }], generationConfig: generationConfig(m) }, 6000); await recordHealth(m, true); return { model: m, ok: true, ms: Date.now() - t0 }; }
    catch (e: any) {
      if (e.status === 400 && /thinking/i.test(String(e.message))) noThink().add(m);
      await recordHealth(m, false, e.status ?? null, String(e.message)); return { model: m, ok: false, status: e.status ?? null, ms: Date.now() - t0, error: String(e.message).slice(0, 160) };
    }
  }));
  await recordHealth('__probe__', true);
  return res;
}

async function availableModels(): Promise<string[] | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const c = global.__geminiModels;
  if (c && Date.now() - c.at < 60 * 60_000) return c.list;
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': key }, signal: ctrl.signal });
    clearTimeout(t);
    const j = await r.json();
    const list = (j.models ?? []).filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent')).map((m: any) => String(m.name).replace('models/', ''));
    if (list.length) global.__geminiModels = { at: Date.now(), list };
    return list.length ? list : null;
  } catch { return null; }
}

function rankModels(avail: string[] | null): string[] {
  if (!avail) return STATIC_FALLBACKS;
  const flash = avail.filter((n) => /^gemini-\d+(\.\d+)?-flash$/.test(n)).sort((a, b) => version(b) - version(a));
  const preview = avail.filter((n) => /^gemini-\d+(\.\d+)?-flash-preview$/.test(n) && version(n) >= 3).sort((a, b) => version(b) - version(a));
  const lite = avail.filter((n) => /^gemini-\d+(\.\d+)?-flash-lite$/.test(n)).sort((a, b) => version(b) - version(a));
  const ranked = [...flash.slice(0, 3), ...preview.slice(0, 1), 'gemini-flash-latest', ...lite.slice(0, 2), 'gemini-flash-lite-latest'].filter((n) => avail.includes(n));
  return ranked.length ? ranked : STATIC_FALLBACKS;
}

async function modelOrder(preferred?: string) {
  const avail = await availableModels();
  const ranked = rankModels(avail);
  let health = await getHealth();
  const now = Date.now();
  const isBad = (m: string) => (health.get(m)?.bad ?? 0) > Date.now();
  const isFresh = (m: string) => (health.get(m)?.ok ?? 0) > now - FRESH_MS && !isBad(m);
  const best = ranked.find((m) => !isBad(m));
  const lastProbe = health.get('__probe__')?.ok ?? 0;
  // Probe in parallel (max ~6 s) when no model is known to work, or every 10 min if a better model might be back.
  if (!ranked.some(isFresh) || (best && !isFresh(best) && now - lastProbe > 10 * 60_000)) {
    await probe(ranked.filter((m) => !isBad(m)).slice(0, 8));
    health = await getHealth();
  }
  const fresh = ranked.filter(isFresh);
  const rest = ranked.filter((m) => !isFresh(m) && !isBad(m));
  const pin = [preferred && /flash/.test(preferred) && (!avail || avail.includes(preferred)) ? preferred : null, process.env.GEMINI_MODEL].filter(Boolean) as string[];
  const order = [...new Set([...pin, ...fresh, ...rest])];
  return { order: order.length ? order : ranked, fresh: new Set(fresh) };
}

async function gemini(model: string, body: any, timeoutMs: number) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error('GEMINI_API_KEY is not set on the server. Add it in Vercel > Settings > Environment Variables and redeploy.'), { code: 'no_key' });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Math.max(3000, timeoutMs));
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: ctrl.signal,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j?.error?.message ?? `Gemini HTTP ${r.status}`), { status: r.status });
    return j;
  } catch (e: any) {
    if (e?.name === 'AbortError') throw Object.assign(new Error(`timed out after ${Math.round(timeoutMs / 1000)}s`), { status: 504 });
    throw e;
  } finally { clearTimeout(timer); }
}

function generationConfig(model: string) {
  // Keep "thinking" short so multi-step tool use fits inside the serverless time limit.
  if (noThink().has(model)) return version(model) >= 3 ? {} : { temperature: 0.2 };
  const v = version(model);
  const lite = model.includes('lite');
  if (v >= 3) return { thinkingConfig: { thinkingLevel: lite ? 'minimal' : 'low' } };
  if (v >= 2.5) return { temperature: 0.2, thinkingConfig: { thinkingBudget: lite ? 0 : 512 } };
  return {};
}

export async function chat(messages: { role: 'user' | 'assistant'; text: string }[], asOfIn?: string, preferredModel?: string) {
  const started = Date.now();
  const BUDGET_MS = 50_000;
  const data = await loadData();
  const asOf = validDate(asOfIn) ?? latestDataDate(data);
  const ctx: Ctx = { data, asOf, proposals: [] };
  const contents: any[] = messages.slice(-16).map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));
  const toolLog: any[] = [];
  const attempts: any[] = [];
  const { order: models, fresh } = await modelOrder(preferredModel);
  let recorded = false;
  let nudged = false;
  let forceFinal = false;
  const baseLen = contents.length;
  let modelIdx = 0;
  const sys = systemPrompt(data, asOf);
  const done = (reply: string) => ({ reply, tool_calls: toolLog, proposals: ctx.proposals, model: models[modelIdx], as_of: asOf, debug: { attempts, elapsed_ms: Date.now() - started } });

  for (let step = 0; step < 8; step++) {
    const remaining = BUDGET_MS - (Date.now() - started);
    const finalOnly = forceFinal || remaining < 14_000 || step === 7;
    let res: any;
    for (;;) {
      const model = models[modelIdx];
      const t0 = Date.now();
      const left = BUDGET_MS - (Date.now() - started);
      try {
        res = await gemini(model, {
          systemInstruction: { parts: [{ text: sys }] }, contents,
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
          toolConfig: finalOnly ? { functionCallingConfig: { mode: 'NONE' } } : undefined,
          generationConfig: generationConfig(model),
        }, Math.min(fresh.has(model) ? 20_000 : 8_000, left));
        attempts.push({ model, step, ok: true, ms: Date.now() - t0 });
        if (!recorded) { recorded = true; await recordHealth(model, true); }
        break;
      } catch (e: any) {
        attempts.push({ model, step, ok: false, status: e.status ?? null, ms: Date.now() - t0, error: String(e.message).slice(0, 160) });
        if (e.status === 400 && /thinking/i.test(String(e.message)) && !noThink().has(model)) { noThink().add(model); continue; }
        if (e.code !== 'no_key') await recordHealth(model, false, e.status ?? null, String(e.message));
        const modelIssue = e.status === 400 && /model|not found|not supported/i.test(String(e.message));
        const retryable = e.status === 404 || e.status === 429 || e.status === 500 || e.status === 503 || e.status === 504 || modelIssue;
        if (retryable && modelIdx < models.length - 1 && Date.now() - started < BUDGET_MS - 6_000) {
          modelIdx++;
          // Never mix models inside one tool-use exchange (thought signatures are model-specific):
          // restart the exchange cleanly with the next model.
          if (contents.length > baseLen) { contents.splice(baseLen); ctx.proposals.length = 0; attempts.push({ model: models[modelIdx], step, ok: null, note: 'restarted exchange with fallback model' }); }
          continue;
        }
        if (e.status === 429) throw Object.assign(new Error('The Gemini free-tier rate limit was reached for every available model. Wait a minute and try again.'), { status: 429 });
        if (e.code === 'no_key') throw e;
        throw Object.assign(new Error(`Gemini request failed: ${e.message}`), { status: 502 });
      }
    }
    const cand = res?.candidates?.[0];
    const parts: any[] = cand?.content?.parts ?? [];
    const calls = parts.filter((p) => p.functionCall);
    if (!calls.length || finalOnly) {
      const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
      if (!text && !nudged && Date.now() - started < BUDGET_MS - 8_000) {
        // Some models occasionally end a tool exchange with an empty message: ask once more for the answer.
        nudged = true; forceFinal = true;
        const last = contents[contents.length - 1];
        const nudge = { text: 'Write the final answer to my question now, using only the tool results above.' };
        if (last?.role === 'user') last.parts = [...last.parts, nudge]; else contents.push({ role: 'user', parts: [nudge] });
        continue;
      }
      return done(text || 'The model returned an empty answer. Please ask again (the data tools ran fine; see "Data used").');
    }
    contents.push(cand.content);
    const responses = [];
    for (const p of calls) {
      const { name, args } = p.functionCall;
      let result: any;
      try { result = await executeTool(name, args ?? {}, ctx); }
      catch (e: any) { result = { error: String(e?.message ?? e) }; }
      toolLog.push({ name, args: args ?? {}, ok: !result?.error, error: result?.error ?? null, rows: result?.row_count ?? result?.count ?? null });
      responses.push({ functionResponse: { name, response: { result: JSON.parse(JSON.stringify(result)) } } });
    }
    contents.push({ role: 'user', parts: responses });
  }
  return done('I needed too many steps for this question. Please narrow it down (a single campaign, date or deal).');
}

/** Diagnostics: which Gemini models this key can use (names and status only; never the key). */
export async function diagnoseModels(extra: string[] = []) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { key_set: false };
  const avail = await availableModels();
  const ranked = rankModels(avail);
  const candidates = [...new Set([...ranked, ...extra.filter((m) => /^[a-z0-9.\-]+$/i.test(m)).slice(0, 4)])].slice(0, 10);
  const tests = await probe(candidates);
  const { order } = await modelOrder();
  return { key_set: true, configured_model: process.env.GEMINI_MODEL ?? null, preference_order_now: order, flash_models_available: (avail ?? []).filter((n) => /flash/.test(n)), tests };
}
