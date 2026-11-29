'use client';
import { useState } from 'react';
import { Card, api, dstr, Empty } from './ui';

export function TaskForm({ team, initial, onDone }: { team: any[]; initial?: any; onDone: () => void }) {
  const [f, setF] = useState<any>({ title: '', description: '', owner_id: '', due_date: '', priority: 'medium', related_type: '', related_id: '', ...initial });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true); setErr(null);
    try { await api('/api/tasks', 'POST', { ...f, owner_id: f.owner_id || null, due_date: f.due_date || null, related_type: f.related_type || null, related_id: f.related_id || null }); onDone(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6">
      <input className="input sm:col-span-6" placeholder="Task title" value={f.title} onChange={(e) => set('title', e.target.value)} />
      <textarea className="input sm:col-span-6" rows={2} placeholder="Details (optional)" value={f.description} onChange={(e) => set('description', e.target.value)} />
      <select className="input sm:col-span-2" value={f.owner_id} onChange={(e) => set('owner_id', e.target.value)}>
        <option value="">Owner…</option>{team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}
      </select>
      <input type="date" className="input sm:col-span-2" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} />
      <select className="input sm:col-span-2" value={f.priority} onChange={(e) => set('priority', e.target.value)}>
        <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
      </select>
      <input className="input sm:col-span-3" placeholder="Related type (opportunity, campaign…)" value={f.related_type ?? ''} onChange={(e) => set('related_type', e.target.value)} />
      <input className="input sm:col-span-3" placeholder="Related id (e.g. O028, SC01)" value={f.related_id ?? ''} onChange={(e) => set('related_id', e.target.value)} />
      <div className="flex items-center gap-2 sm:col-span-6">
        <button className="btn-primary" onClick={save} disabled={busy || !f.title.trim()}>{busy ? 'Saving…' : 'Save task'}</button>
        {err && <span className="text-xs text-rose-700">{err}</span>}
      </div>
    </div>
  );
}

export default function Tasks({ st, refresh }: { st: any; refresh: () => void }) {
  const [showNew, setShowNew] = useState(false);
  const [owner, setOwner] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const tasks = st.tasks.filter((t: any) => !owner || t.owner_id === owner);
  const cols = [['todo', 'To do'], ['in_progress', 'In progress'], ['done', 'Done']];
  const move = async (t: any, status: string) => { try { await api('/api/tasks', 'PATCH', { task_id: t.task_id, status }); refresh(); } catch (e: any) { setErr(e.message); } };
  const del = async (t: any) => { if (!confirm(`Delete task "${t.title}"?`)) return; try { await api(`/api/tasks?id=${t.task_id}`, 'DELETE'); refresh(); } catch (e: any) { setErr(e.message); } };
  const overdueRef = st.as_of;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" onClick={() => setShowNew((v) => !v)}>{showNew ? 'Close' : 'New task'}</button>
        <select className="input" value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">All owners</option>{st.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}
        </select>
        <span className="text-xs text-slate-500">{st.tasks.length} tasks · {st.tasks.filter((t: any) => t.created_by === 'copilot').length} created via the copilot (after confirmation)</span>
        {err && <span className="text-xs text-rose-700">{err}</span>}
      </div>
      {showNew && <TaskForm team={st.team} onDone={() => { setShowNew(false); refresh(); }} />}
      <div className="grid gap-4 lg:grid-cols-3">
        {cols.map(([k, l]) => {
          const list = tasks.filter((t: any) => t.status === k);
          return (
            <Card key={k} title={`${l} (${list.length})`}>
              {list.length === 0 ? <Empty>No tasks.</Empty> : (
                <ul className="space-y-2">
                  {list.map((t: any) => {
                    const due = t.due_date ? dstr(t.due_date) : null;
                    const overdue = due && k !== 'done' && due < overdueRef;
                    return (
                      <li key={t.task_id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium">{t.title}</p>
                          <span className={`chip ${t.priority === 'high' ? 'bg-rose-50 text-rose-700' : t.priority === 'low' ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-800'}`}>{t.priority}</span>
                        </div>
                        {t.description && <p className="mt-1 whitespace-pre-line text-xs text-slate-600">{t.description}</p>}
                        <p className="mt-1.5 text-[11px] text-slate-500">{t.owner_name ?? 'Unassigned'} · {due ? <span className={overdue ? 'font-semibold text-rose-700' : ''}>due {due}{overdue ? ' (overdue vs as-of)' : ''}</span> : 'no due date'}{t.related_type ? ` · ${t.related_type}${t.related_id ? ' ' + t.related_id : ''}` : ''}{t.created_by === 'copilot' ? ' · via copilot' : ''}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {cols.filter(([c]) => c !== k).map(([c, cl]) => <button key={c} className="btn-ghost px-2 py-0.5 text-xs" onClick={() => move(t, c)}>→ {cl}</button>)}
                          <button className="btn-ghost px-2 py-0.5 text-xs text-rose-700" onClick={() => del(t)}>Delete</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
