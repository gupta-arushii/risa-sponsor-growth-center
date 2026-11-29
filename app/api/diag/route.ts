import { handle } from '@/lib/http';
import { diagnoseModels } from '@/lib/copilot';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET(req: Request) {
  const extra = (new URL(req.url).searchParams.get('models') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return handle(async () => await diagnoseModels(extra));
}
