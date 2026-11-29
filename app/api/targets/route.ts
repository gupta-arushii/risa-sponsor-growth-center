import { handle, bad, isDate } from '@/lib/http';
import { tx, audit } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json();
    if (!isDate(b?.effective_date)) bad('effective_date (YYYY-MM-DD) is required.');
    const qg = Number(b.qualified_brands_goal), cg = Number(b.confirmed_partnerships_goal);
    if (!Number.isInteger(qg) || qg < 0 || !Number.isInteger(cg) || cg < 0) bad('Goals must be whole numbers.');
    return await tx(async (c) => {
      await c.query(`insert into targets (effective_at, qualified_brands_goal, confirmed_partnerships_goal, target_version, source) values ($1,$2,$3,$4,'app')`, [`${b.effective_date}T00:00:00+05:30`, qg, cg, b.target_version || 'Updated in app']);
      await audit(c, 'user', 'set_targets', 'targets', null, { effective_date: b.effective_date, qualified_brands_goal: qg, confirmed_partnerships_goal: cg, version: b.target_version });
      return { ok: true };
    });
  });
}
