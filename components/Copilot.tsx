'use client';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from './ui';

type Msg = { role: 'user' | 'assistant'; text: string; tool_calls?: any[]; proposals?: any[]; model?: string; as_of?: string; error?: boolean; note?: boolean; debug?: any };

const SUGGESTIONS = [
  'Where is our biggest bottleneck right now, and what should we do this week?',
  'Which campaigns should we scale, change or stop? Show the evidence.',
  'How much sponsorship cash have we actually collected so far?',
  'As of 15 March, how far were we from the revised target, and which deals could close the gap?',
  'If O028 and O048 close, what happens to projected cash? Use 15 March.',
  'Create a task for the owner of our largest stalled deal to make a rescue call by 18 April.',
  'Did the Beardo sponsor activation increase festival attendance?',
];

export default function Copilot({ asOf, latest, configured, onChanged, prefill, clearPrefill, team }: { asOf: string; latest: string; configured: boolean; onChanged: () => void; prefill: string | null; clearPrefill: () => void; team: any[] }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<Record<string, 'saved' | 'cancelled' | string>>({});
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy]);
  useEffect(() => { if (prefill) { send(prefill); clearPrefill(); } }, [prefill]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', text: t }];
    setMsgs(next); setInput(''); setBusy(true);
    try {
      const r = await api('/api/chat', 'POST', { asOf, messages: next.map((m) => ({ role: m.role, text: m.text })) });
      setMsgs([...next, { role: 'assistant', text: r.reply, tool_calls: r.tool_calls, proposals: r.proposals, model: r.model, as_of: r.as_of, debug: r.debug }]);
    } catch (e: any) {
      setMsgs([...next, { role: 'assistant', text: `**Copilot error:** ${e.message}`, error: true }]);
    } finally { setBusy(false); }
  }

  async function confirm(msgIdx: number, p: any) {
    const key = `${msgIdx}:${p.proposal_id}`;
    try {
      if (p.type === 'create_task') await api('/api/tasks', 'POST', p.payload);
      else if (p.type === 'update_opportunity') await api('/api/opportunities', 'PATCH', p.payload);
      else if (p.type === 'update_campaign') await api('/api/campaigns', 'PATCH', p.payload);
      setApplied((a) => ({ ...a, [key]: 'saved' }));
      setMsgs((m) => [...m, { role: 'assistant', text: `Saved after your confirmation: ${p.summary}.`, note: true }]);
      onChanged();
    } catch (e: any) { setApplied((a) => ({ ...a, [key]: `failed: ${e.message}` })); }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Growth Copilot</p>
            <p className="text-[11px] text-slate-500">Gemini + tools over the live database · answers as of <b>{asOf}</b>{asOf !== latest ? ` (latest data ${latest})` : ''}</p>
          </div>
          {msgs.length > 0 && <button className="btn-ghost px-2 py-0.5 text-xs" onClick={() => { setMsgs([]); setApplied({}); }}>New chat</button>}
        </div>
        {!configured && <p className="mt-2 rounded bg-amber-50 p-2 text-xs text-amber-900">GEMINI_API_KEY is not set on the server, so the copilot cannot answer yet. Add it in Vercel → Settings → Environment Variables, then redeploy.</p>}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {msgs.length === 0 && (
          <div>
            <p className="text-sm text-slate-600">Ask about performance, bottlenecks, targets, what-ifs or the plan. Every number comes from a tool call against the current data; changes are only saved after you confirm.</p>
            <div className="mt-3 space-y-1.5">
              {SUGGESTIONS.map((s) => <button key={s} className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50" onClick={() => send(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : ''}>
            {m.role === 'user' ? (
              <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-700 px-3 py-2 text-sm text-white">{m.text}</div>
            ) : m.note ? (
              <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">✓ {m.text}</div>
            ) : (
              <div className={`rounded-2xl rounded-bl-sm border px-3 py-2 ${m.error ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-white'}`}>
                <div className="prose-chat text-sm leading-relaxed"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown></div>
                {m.tool_calls && m.tool_calls.length > 0 && (
                  <details className="mt-2 text-[11px] text-slate-500">
                    <summary className="cursor-pointer">Data used: {m.tool_calls.map((t) => t.name).join(', ')} · as of {m.as_of}</summary>
                    <ul className="mt-1 space-y-0.5">
                      {m.tool_calls.map((t, j) => <li key={j} className="break-all font-mono">{t.ok ? '✓' : '✗'} {t.name}({JSON.stringify(t.args)}){t.rows != null ? ` → ${t.rows} rows` : ''}{t.error ? ` — ${t.error}` : ''}</li>)}
                    </ul>
                    {m.model && <p className="mt-1">Model: {m.model}{m.debug?.elapsed_ms ? ` · ${(m.debug.elapsed_ms / 1000).toFixed(1)}s` : ''}{m.debug?.attempts?.some((a: any) => a.ok === false) ? ` · fallbacks: ${m.debug.attempts.filter((a: any) => a.ok === false).map((a: any) => `${a.model} (${a.status ?? 'err'})`).join(', ')}` : ''}</p>}
                  </details>
                )}
                {m.proposals && m.proposals.map((p) => {
                  const st = applied[`${i}:${p.proposal_id}`];
                  return (
                    <div key={p.proposal_id} className="mt-2 rounded-lg border border-blue-200 bg-blue-50 p-2">
                      <p className="text-xs font-semibold text-blue-900">Proposed action (not saved yet)</p>
                      <p className="text-xs text-blue-900">{p.summary}</p>
                      {p.payload?.description && <p className="mt-0.5 text-[11px] text-blue-800">{p.payload.description}</p>}
                      <div className="mt-1.5 flex gap-2">
                        {!st && <><button className="btn-primary px-2 py-0.5 text-xs" onClick={() => confirm(i, p)}>Confirm</button><button className="btn-ghost px-2 py-0.5 text-xs" onClick={() => setApplied((a) => ({ ...a, [`${i}:${p.proposal_id}`]: 'cancelled' }))}>Cancel</button></>}
                        {st === 'saved' && <span className="text-xs font-medium text-emerald-700">✓ Saved</span>}
                        {st === 'cancelled' && <span className="text-xs text-slate-500">Cancelled, nothing saved</span>}
                        {st && st.startsWith('failed') && <span className="text-xs text-rose-700">{st}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="text-xs text-slate-500">Checking the data…</div>}
        <div ref={end} />
      </div>
      <form className="border-t border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <div className="flex gap-2">
          <textarea className="input min-h-[42px] flex-1 resize-none" rows={2} placeholder="Ask the copilot…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} />
          <button className="btn-primary self-end" disabled={busy || !input.trim()}>Send</button>
        </div>
      </form>
    </div>
  );
}
