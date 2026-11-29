import { handle, bad } from '@/lib/http';
import { chat } from '@/lib/copilot';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function POST(req: Request) {
  return handle(async () => {
    const body = await req.json();
    const messages = Array.isArray(body?.messages) ? body.messages.filter((m: any) => (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim()) : [];
    if (!messages.length || messages[messages.length - 1].role !== 'user') bad('Send at least one user message.');
    return await chat(messages.map((m: any) => ({ role: m.role, text: String(m.text).slice(0, 4000) })), body?.asOf, typeof body?.model === 'string' ? body.model : undefined);
  });
}
