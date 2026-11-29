import { handle, bad, isDate } from '@/lib/http';
import { q, tx, audit, newId } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json();
    const id = String(b?.opportunity_id ?? '').toUpperCase();
    const opp = (await q('select * from opportunities where opportunity_id=$1', [id]))[0];
    if (!opp) bad('Unknown opportunity.');
    if (opp.support_type !== 'cash') bad('This is an in-kind partnership: it produces no cash receipt.');
    const st = (await q(`select stage, confirmed_value_inr from v_opportunity_history where opportunity_id=$1 order by effective_at desc, recorded_at desc, history_id desc limit 1`, [id]))[0];
    if (!st || st.stage !== 'partner_confirmed') bad('Record payments only for confirmed partnerships.');
    const amount = Number(b.amount_inr);
    if (!Number.isFinite(amount) || amount <= 0) bad('Amount must be positive.');
    const paid = (await q('select coalesce(sum(amount_inr),0)::numeric as s from payments where opportunity_id=$1', [id]))[0];
    if (Number(paid.s) + amount > Number(st.confirmed_value_inr) + 0.5) bad(`Receipts would exceed the confirmed value (${Number(st.confirmed_value_inr)}).`);
    if (!isDate(b.paid_date)) bad('paid_date (YYYY-MM-DD) is required.');
    const pid = newId('PAY');
    return await tx(async (c) => {
      await c.query('insert into payments (payment_id, opportunity_id, amount_inr, paid_at, note) values ($1,$2,$3,$4,$5)', [pid, id, amount, `${b.paid_date}T12:00:00+05:30`, b.note ?? null]);
      await audit(c, 'user', 'record_payment', 'payment', pid, { opportunity_id: id, brand: opp.brand_name, amount_inr: amount, paid_date: b.paid_date });
      return { ok: true, payment_id: pid };
    });
  });
}
export async function DELETE(req: Request) {
  return handle(async () => {
    const id = new URL(req.url).searchParams.get('id');
    const cur = (await q('select * from payments where payment_id=$1', [id]))[0];
    if (!cur) bad('Payment not found.');
    await tx(async (c) => { await c.query('delete from payments where payment_id=$1', [id]); await audit(c, 'user', 'delete_payment', 'payment', id, { opportunity_id: cur.opportunity_id, amount_inr: Number(cur.amount_inr) }); });
    return { ok: true };
  });
}
