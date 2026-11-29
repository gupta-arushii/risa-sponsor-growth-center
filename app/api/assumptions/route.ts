import { handle, bad } from '@/lib/http';
import { q, tx, audit } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function PATCH(req: Request) {
  return handle(async () => {
    const b = await req.json();
    const cur = (await q('select * from assumptions where key=$1', [b?.key]))[0];
    if (!cur) bad('Unknown assumption.');
    for (const k of ['base', 'stretch']) if (b[k] !== undefined && b[k] !== null && !Number.isFinite(Number(b[k]))) bad(`${k} must be a number.`);
    if (cur.unit === 'ratio') for (const k of ['base', 'stretch']) if (b[k] !== undefined && b[k] !== null && (Number(b[k]) < 0 || Number(b[k]) > 1)) bad('Ratios must be between 0 and 1.');
    return await tx(async (c) => {
      await c.query('update assumptions set base=coalesce($2,base), stretch=coalesce($3,stretch), updated_at=now() where key=$1', [cur.key, b.base ?? null, b.stretch ?? null]);
      await audit(c, 'user', 'update_assumption', 'assumption', cur.key, { from: { base: Number(cur.base), stretch: cur.stretch === null ? null : Number(cur.stretch) }, to: { base: b.base, stretch: b.stretch } });
      return { ok: true };
    });
  });
}
