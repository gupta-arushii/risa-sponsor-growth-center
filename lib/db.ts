import { Pool, types, type PoolClient } from 'pg';

// Return DATE columns as 'YYYY-MM-DD' strings (no timezone shifting).
types.setTypeParser(1082, (v: string) => v);
import original from './data/original.json';
import { DEFAULT_ASSUMPTIONS, DEFAULT_CAMPAIGN_BUDGETS } from './defaults';

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __schemaReady: Promise<void> | undefined;
}

function connectionString(): string {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error('DATABASE_URL is not set. Add a Postgres database (e.g. Neon from the Vercel Storage tab).');
  return url;
}

export function pool(): Pool {
  if (!global.__pgPool) {
    const cs = connectionString();
    const local = /localhost|127\.0\.0\.1|\/var\/run|host=\//.test(cs);
    global.__pgPool = new Pool({
      connectionString: cs,
      max: 5,
      idleTimeoutMillis: 10_000,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
  }
  return global.__pgPool;
}

export async function q<T = any>(text: string, params: any[] = []): Promise<T[]> {
  await ensureSchema();
  const r = await pool().query(text, params);
  return r.rows as T[];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const c = await pool().connect();
  try {
    await c.query('begin');
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export const SCHEMA_SQL = `
create table if not exists meta (key text primary key, value jsonb);
create table if not exists event (event_name text, history_start timestamptz, history_end timestamptz, event_starts_at timestamptz, event_ends_at timestamptz, timezone text, currency text, fictional boolean);
create table if not exists targets (row_id serial primary key, effective_at timestamptz not null, qualified_brands_goal int, confirmed_partnerships_goal int, target_version text, source text not null default 'original', recorded_at timestamptz not null default now());
create table if not exists team (owner_id text primary key, owner_name text not null, role text);
create table if not exists brands (brand_id text primary key, brand_name text not null, industry text, owner_id text, owner_name text, created_at timestamptz, source text not null default 'original');
create table if not exists contacts (contact_id text primary key, contact_name text, job_title text, brand_id text, brand_name text, created_at timestamptz, source text not null default 'original');
create table if not exists sponsor_campaigns (sponsor_campaign_id text primary key, campaign_name text not null, channel text, objective text, audience text, owner_id text, owner_name text, planned_start_at timestamptz, planned_end_at timestamptz, created_at timestamptz, status text not null default 'active', budget_inr numeric, budget_is_assumption boolean not null default true, notes text, source text not null default 'original', updated_at timestamptz);
create table if not exists interactions (row_id serial primary key, interaction_id text not null, attempt_id text, origin_interaction_id text, brand_id text, brand_name text, contact_id text, contact_name text, sponsor_campaign_id text, campaign_name text, owner_id text, channel text, event_type text, outcome text, summary text, occurred_at timestamptz, source text not null default 'original', recorded_at timestamptz not null default now());
create table if not exists qualification_history (row_id serial primary key, history_id text not null, brand_id text, brand_name text, qualification_status text, reason text, sponsor_campaign_id text, source_campaign_name text, effective_at timestamptz, source text not null default 'original', recorded_at timestamptz not null default now());
create table if not exists opportunities (opportunity_id text primary key, opportunity_name text, brand_id text, brand_name text, primary_contact_id text, primary_contact_name text, sponsor_campaign_id text, originating_campaign_name text, support_type text, created_at timestamptz, source text not null default 'original');
create table if not exists opportunity_history (row_id serial primary key, history_id text not null, opportunity_id text, opportunity_name text, brand_id text, brand_name text, stage text, proposed_value_inr numeric, confirmed_value_inr numeric, owner_id text, owner_name text, effective_at timestamptz, note text, source text not null default 'original', recorded_at timestamptz not null default now());
create table if not exists activations (activation_id text primary key, brand_id text, brand_name text, opportunity_id text, opportunity_name text, attendee_campaign_id text, attendee_campaign_name text, activation_note text, linked_at timestamptz, source text not null default 'original');
create table if not exists payments (payment_id text primary key, opportunity_id text not null, amount_inr numeric not null, paid_at timestamptz not null, note text, recorded_at timestamptz not null default now());
create table if not exists tasks (task_id text primary key, title text not null, description text, owner_id text, owner_name text, due_date date, status text not null default 'todo', priority text not null default 'medium', related_type text, related_id text, created_by text not null default 'user', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists assumptions (key text primary key, label text not null, base numeric, stretch numeric, unit text, kind text not null, evidence text, group_name text not null, sort int not null default 0, updated_at timestamptz);
create table if not exists model_health (model text primary key, last_ok_at timestamptz, bad_until timestamptz, last_error text, updated_at timestamptz not null default now());
create table if not exists audit_log (id serial primary key, at timestamptz not null default now(), actor text not null, action text not null, entity text, entity_id text, details jsonb);

create or replace view v_interactions as select distinct on (interaction_id) * from interactions order by interaction_id, row_id;
create or replace view v_qualification_history as select distinct on (history_id) * from qualification_history order by history_id, row_id;
create or replace view v_opportunity_history as select distinct on (history_id) * from opportunity_history order by history_id, row_id;

create or replace function opp_state_asof(cutoff timestamptz)
returns table (opportunity_id text, opportunity_name text, brand_id text, brand_name text, stage text, proposed_value_inr numeric, confirmed_value_inr numeric, owner_id text, owner_name text, effective_at timestamptz, support_type text, sponsor_campaign_id text, originating_campaign_name text, industry text, opp_created_at timestamptz)
language sql stable as $$
  select distinct on (h.opportunity_id) h.opportunity_id, h.opportunity_name, h.brand_id, h.brand_name, h.stage, h.proposed_value_inr, h.confirmed_value_inr, h.owner_id, h.owner_name, h.effective_at,
         o.support_type, o.sponsor_campaign_id, o.originating_campaign_name, b.industry, o.created_at
  from v_opportunity_history h
  join opportunities o on o.opportunity_id = h.opportunity_id
  left join brands b on b.brand_id = h.brand_id
  where h.effective_at <= cutoff and o.created_at <= cutoff
  order by h.opportunity_id, h.effective_at desc, h.recorded_at desc, h.history_id desc
$$;

create or replace function qual_state_asof(cutoff timestamptz)
returns table (brand_id text, brand_name text, qualification_status text, reason text, sponsor_campaign_id text, source_campaign_name text, effective_at timestamptz, industry text)
language sql stable as $$
  select distinct on (q.brand_id) q.brand_id, q.brand_name, q.qualification_status, q.reason, q.sponsor_campaign_id, q.source_campaign_name, q.effective_at, b.industry
  from v_qualification_history q left join brands b on b.brand_id = q.brand_id
  where q.effective_at <= cutoff
  order by q.brand_id, q.effective_at desc, q.recorded_at desc, q.history_id desc
$$;

create or replace function targets_asof(cutoff timestamptz)
returns table (effective_at timestamptz, qualified_brands_goal int, confirmed_partnerships_goal int, target_version text)
language sql stable as $$
  select effective_at, qualified_brands_goal, confirmed_partnerships_goal, target_version from targets
  where effective_at <= cutoff order by effective_at desc, recorded_at desc, row_id desc limit 1
$$;
`;

const TABLES_TO_CLEAR = ['payments', 'tasks', 'audit_log', 'activations', 'opportunity_history', 'opportunities', 'qualification_history', 'interactions', 'sponsor_campaigns', 'contacts', 'brands', 'team', 'targets', 'event', 'assumptions', 'meta'];

export async function seedOriginal(c: PoolClient, opts: { keepTasks?: boolean } = {}) {
  const d: any = original;
  for (const t of TABLES_TO_CLEAR) {
    if (opts.keepTasks && t === 'tasks') continue;
    await c.query(`delete from ${t}`);
  }
  const ins = async (table: string, cols: string[], rows: any[]) => {
    if (!rows.length) return;
    await c.query(
      `insert into ${table} (${cols.join(',')}) select ${cols.join(',')} from json_populate_recordset(null::${table}, $1::json)`,
      [JSON.stringify(rows)],
    );
  };
  await ins('event', ['event_name', 'history_start', 'history_end', 'event_starts_at', 'event_ends_at', 'timezone', 'currency', 'fictional'], d.event);
  await ins('targets', ['effective_at', 'qualified_brands_goal', 'confirmed_partnerships_goal', 'target_version'], d.targets);
  await ins('brands', ['brand_id', 'brand_name', 'industry', 'owner_id', 'owner_name', 'created_at'], d.brands);
  await ins('contacts', ['contact_id', 'contact_name', 'job_title', 'brand_id', 'brand_name', 'created_at'], d.contacts);
  const camps = d.sponsor_campaigns.map((r: any) => ({ ...r, budget_inr: DEFAULT_CAMPAIGN_BUDGETS[r.sponsor_campaign_id] ?? null, budget_is_assumption: true, status: 'active' }));
  await ins('sponsor_campaigns', ['sponsor_campaign_id', 'campaign_name', 'channel', 'objective', 'audience', 'owner_id', 'owner_name', 'planned_start_at', 'planned_end_at', 'created_at', 'budget_inr', 'budget_is_assumption', 'status'], camps);
  await ins('interactions', ['interaction_id', 'attempt_id', 'origin_interaction_id', 'brand_id', 'brand_name', 'contact_id', 'contact_name', 'sponsor_campaign_id', 'campaign_name', 'owner_id', 'channel', 'event_type', 'outcome', 'summary', 'occurred_at'], d.interactions);
  await ins('qualification_history', ['history_id', 'brand_id', 'brand_name', 'qualification_status', 'reason', 'sponsor_campaign_id', 'source_campaign_name', 'effective_at'], d.qualification_history);
  await ins('opportunities', ['opportunity_id', 'opportunity_name', 'brand_id', 'brand_name', 'primary_contact_id', 'primary_contact_name', 'sponsor_campaign_id', 'originating_campaign_name', 'support_type', 'created_at'], d.opportunities);
  await ins('opportunity_history', ['history_id', 'opportunity_id', 'opportunity_name', 'brand_id', 'brand_name', 'stage', 'proposed_value_inr', 'confirmed_value_inr', 'owner_id', 'owner_name', 'effective_at'], d.opportunity_history);
  await ins('activations', ['activation_id', 'brand_id', 'brand_name', 'opportunity_id', 'opportunity_name', 'attendee_campaign_id', 'attendee_campaign_name', 'activation_note', 'linked_at'], d.activations);
  // Team roster is derived from owner ids that appear in the source tables (no invented people).
  const team = new Map<string, string>();
  for (const r of [...d.brands, ...d.sponsor_campaigns, ...d.opportunity_history]) if (r.owner_id && r.owner_name) team.set(r.owner_id, r.owner_name);
  for (const [id, name] of team) await c.query('insert into team (owner_id, owner_name) values ($1,$2) on conflict do nothing', [id, name]);
  for (const a of DEFAULT_ASSUMPTIONS) {
    await c.query('insert into assumptions (key,label,base,stretch,unit,kind,evidence,group_name,sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [a.key, a.label, a.base, a.stretch ?? null, a.unit, a.kind, a.evidence, a.group, a.sort]);
  }
  await c.query(`insert into meta (key, value) values ('seeded_at', to_jsonb(now()::text)) on conflict (key) do update set value = excluded.value`);
  await c.query(`insert into audit_log (actor, action, entity, details) values ('system', 'load_original_dataset', 'all', $1)`, [JSON.stringify({ rows: Object.fromEntries(Object.entries(d).map(([k, v]: any) => [k, v.length])) })]);
}

async function initSchema() {
  // One transaction with a transaction-scoped advisory lock: safe behind a transaction-mode
  // connection pooler (Neon/PgBouncer) and safe when several serverless instances start at once.
  const c = await pool().connect();
  try {
    await c.query('begin');
    await c.query('select pg_advisory_xact_lock(424242)');
    await c.query(SCHEMA_SQL);
    const r = await c.query(`select count(*)::int as n from brands`);
    if (r.rows[0].n === 0) await seedOriginal(c);
    await c.query('commit');
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export function ensureSchema(): Promise<void> {
  if (!global.__schemaReady) {
    global.__schemaReady = initSchema().catch((e) => {
      global.__schemaReady = undefined;
      throw e;
    });
  }
  return global.__schemaReady;
}

export async function audit(c: PoolClient | null, actor: string, action: string, entity: string, entityId: string | null, details: any) {
  const sql = 'insert into audit_log (actor, action, entity, entity_id, details) values ($1,$2,$3,$4,$5)';
  const params = [actor, action, entity, entityId, JSON.stringify(details ?? {})];
  if (c) await c.query(sql, params);
  else await q(sql, params);
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}
