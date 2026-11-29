import { handle, bad, isDate } from '@/lib/http';
import { q, tx, audit, newId } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function PATCH(req: Request) {
  return handle(async () => {
    const b = await req.json();
    const cur = (await q('select * from sponsor_campaigns where sponsor_campaign_id=$1', [b?.sponsor_campaign_id]))[0];
    if (!cur) bad('Unknown campaign.');
    if (b.status && !['active', 'paused', 'stopped'].includes(b.status)) bad('Invalid status.');
    if (b.budget_inr !== null && b.budget_inr !== undefined && (!Number.isFinite(Number(b.budget_inr)) || Number(b.budget_inr) < 0)) bad('Budget must be a non-negative number.');
    let owner: any = null;
    if (b.owner_id) { owner = (await q('select * from team where owner_id=$1', [b.owner_id]))[0]; if (!owner) bad('Unknown owner.'); }
    const actor = b.actor === 'copilot' ? 'copilot (confirmed by user)' : 'user';
    return await tx(async (c) => {
      const r = await c.query(`update sponsor_campaigns set status=coalesce($2,status), budget_inr=coalesce($3,budget_inr), owner_id=coalesce($4,owner_id), owner_name=coalesce($5,owner_name), notes=coalesce($6,notes), budget_is_assumption = case when $3::numeric is null then budget_is_assumption else coalesce($7, budget_is_assumption) end, updated_at=now() where sponsor_campaign_id=$1 returning *`,
        [cur.sponsor_campaign_id, b.status ?? null, b.budget_inr ?? null, owner?.owner_id ?? null, owner?.owner_name ?? null, b.notes ?? null, typeof b.budget_is_assumption === 'boolean' ? b.budget_is_assumption : null]);
      await audit(c, actor, 'update_campaign', 'campaign', cur.sponsor_campaign_id, { from: { status: cur.status, budget_inr: cur.budget_inr, owner: cur.owner_name }, to: { status: b.status, budget_inr: b.budget_inr, owner: owner?.owner_name, notes: b.notes } });
      return { campaign: r.rows[0] };
    });
  });
}
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json();
    if (!b?.campaign_name || !String(b.campaign_name).trim()) bad('Campaign name is required.');
    if (!['email', 'linkedin', 'introduction', 'web_inbound'].includes(b.channel)) bad('Channel must be email, linkedin, introduction or web_inbound.');
    const owner = (await q('select * from team where owner_id=$1', [b.owner_id]))[0];
    if (!owner) bad('Pick an owner.');
    if (b.start_date && !isDate(b.start_date)) bad('Bad start date');
    const id = newId('SC');
    return await tx(async (c) => {
      const r = await c.query(`insert into sponsor_campaigns (sponsor_campaign_id, campaign_name, channel, objective, audience, owner_id, owner_name, planned_start_at, planned_end_at, created_at, status, budget_inr, budget_is_assumption, notes, source) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,now(),'active',$10,$11,$12,'app') returning *`,
        [id, String(b.campaign_name).trim(), b.channel, b.objective ?? '', b.audience ?? '', owner.owner_id, owner.owner_name, b.start_date ? `${b.start_date}T09:00:00+05:30` : null, b.end_date ? `${b.end_date}T18:00:00+05:30` : null, b.budget_inr ?? null, b.budget_is_assumption !== false, b.notes ?? null]);
      await audit(c, 'user', 'create_campaign', 'campaign', id, { name: b.campaign_name, channel: b.channel, owner: owner.owner_name, budget_inr: b.budget_inr });
      return { campaign: r.rows[0] };
    });
  });
}
