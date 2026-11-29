import { handle } from '@/lib/http';
import { q } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function GET() { return handle(async () => ({ audit: await q('select * from audit_log order by id desc limit 200') })); }
