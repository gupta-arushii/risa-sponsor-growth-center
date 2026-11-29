import { handle, bad, isDate, asOfStamp } from '@/lib/http';
import { q, tx, audit, newId } from '@/lib/db';
import { STAGES } from '@/lib/engine';
export const dynamic = 'force-dynamic';

// Update = append a new full-state history version effective at the selected as-of date (23:59 IST).
export async function PATCH(req: Request) {
  return handle(async () => {
    const b = await req.json();
    const id = String(b?.opportunity_id ?? '').toUpperCase();
    const opp = (await q('select * from opportunities where opportunity_id=$1', [id]))[0];
    if (!opp) bad(`Unknown opportunity ${id}`);
    if (!isDate(b.as_of)) bad('as_of (YYYY-MM-DD) is required.');
    if (b.stage && !(STAGES as readonly string[]).includes(b.stage)) bad('Invalid stage.');
    for (const k of ['proposed_value_inr', 'confirmed_value_inr']) if (b[k] !== null && b[k] !== undefined && (!Number.isFinite(Number(b[k])) || Number(b[k]) < 0)) bad(`${k} must be a non-negative number.`);
    let stamp = new Date(asOfStamp(b.as_of));
    if (stamp.getTime() < new Date(opp.created_at).getTime()) stamp = new Date(new Date(opp.created_at).getTime() + 60_000);
    const prev = (await q(`select * from v_opportunity_history where opportunity_id=$1 and effective_at <= $2 order by effective_at desc, recorded_at desc, history_id desc limit 1`, [id, stamp.toISOString()]))[0];
    let owner: any = null;
    if (b.owner_id) { owner = (await q('select * from team where owner_id=$1', [b.owner_id]))[0]; if (!owner) bad('Unknown owner.'); }
    const stage = b.stage ?? prev?.stage ?? 'prospecting';
    const proposed = b.proposed_value_inr ?? (prev ? Number(prev.proposed_value_inr) : 0);
    let confirmed = b.confirmed_value_inr ?? (prev ? Number(prev.confirmed_value_inr) : 0);
    if (stage === 'partner_confirmed' && (b.confirmed_value_inr === null || b.confirmed_value_inr === undefined) && !confirmed) confirmed = proposed;
    if (stage !== 'partner_confirmed') confirmed = 0;
    const hid = newId('OH');
    const actor = b.actor === 'copilot' ? 'copilot (confirmed by user)' : 'user';
    return await tx(async (c) => {
      await c.query(`insert into opportunity_history (history_id, opportunity_id, opportunity_name, brand_id, brand_name, stage, proposed_value_inr, confirmed_value_inr, owner_id, owner_name, effective_at, note, source) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'app')`,
        [hid, id, opp.opportunity_name, opp.brand_id, opp.brand_name, stage, proposed, confirmed, owner?.owner_id ?? prev?.owner_id ?? null, owner?.owner_name ?? prev?.owner_name ?? null, stamp.toISOString(), b.note ?? null]);
      await audit(c, actor, 'update_opportunity', 'opportunity', id, { from: prev ? { stage: prev.stage, proposed: Number(prev.proposed_value_inr), confirmed: Number(prev.confirmed_value_inr), owner: prev.owner_name } : null, to: { stage, proposed, confirmed, owner: owner?.owner_name ?? prev?.owner_name }, effective_at: stamp.toISOString(), note: b.note ?? null });
      return { ok: true, history_id: hid, effective_at: stamp.toISOString() };
    });
  });
}

// Create a new opportunity (and a new brand if brand_id is not given).
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json();
    if (!isDate(b.as_of)) bad('as_of is required.');
    const camp = (await q('select * from sponsor_campaigns where sponsor_campaign_id=$1', [b.sponsor_campaign_id]))[0];
    if (!camp) bad('Pick the campaign that sourced this opportunity.');
    const owner = (await q('select * from team where owner_id=$1', [b.owner_id]))[0];
    if (!owner) bad('Pick an owner.');
    const proposed = Number(b.proposed_value_inr ?? 0);
    if (!Number.isFinite(proposed) || proposed < 0) bad('Proposed value must be a non-negative number.');
    const stage = b.stage && (STAGES as readonly string[]).includes(b.stage) ? b.stage : 'prospecting';
    const stamp = asOfStamp(b.as_of);
    return await tx(async (c) => {
      let brand: any;
      if (b.brand_id) {
        brand = (await c.query('select * from brands where brand_id=$1', [b.brand_id])).rows[0];
        if (!brand) bad('Unknown brand.');
      } else {
        if (!b.brand_name || !String(b.brand_name).trim()) bad('Brand name is required.');
        brand = { brand_id: newId('A'), brand_name: String(b.brand_name).trim(), industry: b.industry || 'Unknown' };
        await c.query(`insert into brands (brand_id, brand_name, industry, owner_id, owner_name, created_at, source) values ($1,$2,$3,$4,$5,$6,'app')`, [brand.brand_id, brand.brand_name, brand.industry, owner.owner_id, owner.owner_name, stamp]);
        await audit(c, 'user', 'create_brand', 'brand', brand.brand_id, { brand_name: brand.brand_name, industry: brand.industry });
      }
      const oid = newId('O');
      const name = `${brand.brand_name} festival partnership`;
      await c.query(`insert into opportunities (opportunity_id, opportunity_name, brand_id, brand_name, sponsor_campaign_id, originating_campaign_name, support_type, created_at, source) values ($1,$2,$3,$4,$5,$6,$7,$8,'app')`,
        [oid, name, brand.brand_id, brand.brand_name, camp.sponsor_campaign_id, camp.campaign_name, b.support_type === 'in_kind' ? 'in_kind' : 'cash', stamp]);
      await c.query(`insert into opportunity_history (history_id, opportunity_id, opportunity_name, brand_id, brand_name, stage, proposed_value_inr, confirmed_value_inr, owner_id, owner_name, effective_at, note, source) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'app')`,
        [newId('OH'), oid, name, brand.brand_id, brand.brand_name, stage, proposed, stage === 'partner_confirmed' ? proposed : 0, owner.owner_id, owner.owner_name, stamp, 'Created in app']);
      await audit(c, 'user', 'create_opportunity', 'opportunity', oid, { brand: brand.brand_name, campaign: camp.campaign_name, stage, proposed, support_type: b.support_type });
      return { ok: true, opportunity_id: oid };
    });
  });
}
