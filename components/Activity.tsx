'use client';
import { useState } from 'react';
import { Card, api, dtstr } from './ui';
export default function Activity({ st, refresh }: { st: any; refresh: () => void }) {
  const [txt, setTxt] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const reset = async () => {
    try { await api('/api/admin/reset', 'POST', { confirm: 'RESET' }); setTxt(''); setMsg('Original dataset restored. Tasks, payments and edits were cleared.'); refresh(); } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="space-y-4">
      <Card title="Change log" subtitle="Every write (by a person or by the copilot after confirmation) is recorded here.">
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full">
            <thead className="sticky top-0 bg-slate-50"><tr>{['When (IST)', 'Actor', 'Action', 'Entity', 'Details'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {st.audit.map((a: any) => (
                <tr key={a.id}><td className="td text-xs">{dtstr(a.at)}</td><td className="td text-xs">{a.actor}</td><td className="td text-xs font-medium">{a.action}</td><td className="td text-xs">{a.entity} {a.entity_id}</td><td className="td max-w-[560px] truncate text-xs text-slate-600" title={JSON.stringify(a.details)}>{JSON.stringify(a.details)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Reset to the original dataset" subtitle="Restores the provided RISA sponsor dataset exactly (for testing). Removes all edits, tasks and payments.">
        <div className="flex flex-wrap items-center gap-2">
          <input className="input" placeholder='Type RESET to confirm' value={txt} onChange={(e) => setTxt(e.target.value)} />
          <button className="btn-danger" disabled={txt !== 'RESET'} onClick={reset}>Reset data</button>
          {msg && <span className="text-sm text-slate-600">{msg}</span>}
        </div>
      </Card>
    </div>
  );
}
