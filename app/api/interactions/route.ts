import { handle, bad, isDate } from '@/lib/http';
import { q, tx, audit, newId } from '@/lib/db';
export const dynamic = 'force-dynamic';
const EVENTS: Record<string, string[]> = { outreach_sent: ['sent'], replied: ['positive', 'neutral', 'not_interested', 'wrong_contact'], meeting_booked: ['scheduled'], meeting_held: ['attended'], opt_out: ['do_not_contact'], introduction_received: ['introduced'], web_inbound: ['interest_submitted'] };
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json();
    const brand = (await q('select * from brands where brand_id=$1', [b?.brand_id]))[0];
    if (!brand) bad('Pick a brand.');
    const camp = (await q('select * from sponsor_campaigns where sponsor_campaign_id=$1', [b.sponsor_campaign_id]))[0];
    if (!camp) bad('Pick a campaign.');
    if (!EVENTS[b.event_type]) bad('Invalid event type.');
    const outcome = EVENTS[b.event_type].includes(b.outcome) ? b.outcome : EVENTS[b.event_type][0];
    if (!isDate(b.date)) bad('date (YYYY-MM-DD) is required.');
    const isRoot = ['outreach_sent', 'introduction_received', 'web_inbound'].includes(b.event_type);
    const iid = newId('SI');
    const contact = (await q('select * from contacts where brand_id=$1 order by created_at limit 1', [brand.brand_id]))[0];
    return await tx(async (c) => {
      await c.query(`insert into interactions (interaction_id, attempt_id, origin_interaction_id, brand_id, brand_name, contact_id, contact_name, sponsor_campaign_id, campaign_name, owner_id, channel, event_type, outcome, summary, occurred_at, source) values ($1,$2,null,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'app')`,
        [iid, isRoot ? newId('SA') : (b.attempt_id || newId('SA')), brand.brand_id, brand.brand_name, contact?.contact_id ?? null, contact?.contact_name ?? null, camp.sponsor_campaign_id, camp.campaign_name, camp.owner_id, camp.channel, b.event_type, outcome, b.summary || 'Logged in app', `${b.date}T12:00:00+05:30`]);
      await audit(c, 'user', 'log_interaction', 'interaction', iid, { brand: brand.brand_name, campaign: camp.campaign_name, event_type: b.event_type, outcome, date: b.date });
      return { ok: true, interaction_id: iid };
    });
  });
}
