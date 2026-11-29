import { handle, isDate } from '@/lib/http';
import { loadData, snapshot, latestDataDate } from '@/lib/engine';
import { planModel } from '@/lib/plan';
import { q } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  return handle(async () => {
    const url = new URL(req.url);
    const d = await loadData();
    const latest = latestDataDate(d);
    const asOf = isDate(url.searchParams.get('asOf')) ? url.searchParams.get('asOf')! : latest;
    const audit = await q('select id, at, actor, action, entity, entity_id, details from audit_log order by id desc limit 80');
    return {
      as_of: asOf, latest_data_date: latest,
      snapshot: snapshot(d, asOf),
      plan: planModel(d),
      team: d.team,
      campaigns_raw: d.campaigns,
      tasks: d.tasks,
      payments: d.payments.map((p: any) => ({ payment_id: p.payment_id, opportunity_id: p.opportunity_id, amount_inr: p.amount_inr, paid_at: p.paid_at, note: p.note })),
      assumptions: d.assumptions,
      brands: d.brands.map((b: any) => ({ brand_id: b.brand_id, brand_name: b.brand_name, industry: b.industry })),
      audit,
      gemini_configured: Boolean(process.env.GEMINI_API_KEY),
    };
  });
}
