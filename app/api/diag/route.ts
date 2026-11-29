import { handle } from '@/lib/http';
import { diagnoseModels } from '@/lib/copilot';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET() { return handle(async () => await diagnoseModels()); }
