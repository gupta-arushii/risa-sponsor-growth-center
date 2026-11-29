import { handle } from '@/lib/http';
import { loadData, latestDataDate } from '@/lib/engine';
import { executeTool } from '@/lib/copilot';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json();
    const d = await loadData();
    return await executeTool('what_if', { as_of: b.asOf, win: b.win ?? [], lose: b.lose ?? [], collection_rate: typeof b.collection_rate === 'number' ? b.collection_rate : undefined }, { data: d, asOf: b.asOf ?? latestDataDate(d), proposals: [] });
  });
}
