import { handle, bad } from '@/lib/http';
import { ensureSchema, pool, seedOriginal } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json().catch(() => ({}));
    if (b?.confirm !== 'RESET') bad('Send {"confirm":"RESET"} to restore the original dataset.');
    await ensureSchema();
    const c = await pool().connect();
    try {
      await c.query('begin');
      await seedOriginal(c);
      await c.query(`insert into audit_log (actor, action, entity, details) values ('user', 'reset_to_original', 'all', '{}')`);
      await c.query('commit');
    } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
    return { ok: true };
  });
}
