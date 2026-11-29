'use client';
import React from 'react';

export const inr = (v: number | null | undefined, compact = true) => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (compact && Math.abs(v) >= 100000) return `₹${(Math.round(v / 1000) / 100).toLocaleString('en-IN')}L`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
};
export const pct = (v: number | null | undefined, dp = 0) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(dp)}%`);
export const num = (v: number | null | undefined, dp = 0) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: dp }));
export const dstr = (v: any) => (v ? new Date(new Date(v).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10) : '—');
export const dtstr = (v: any) => (v ? new Date(new Date(v).getTime() + 5.5 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : '—');

export function Card({ title, subtitle, right, children, className = '' }: { title?: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div>
            {title && <h3 className="text-sm font-semibold text-slate-900">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {right}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Kpi({ label, value, sub, tone = 'default', tag }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'default' | 'good' | 'bad' | 'warn'; tag?: React.ReactNode }) {
  const toneCls = tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-rose-700' : tone === 'warn' ? 'text-amber-700' : 'text-slate-900';
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-slate-500">{label}</p>{tag}</div>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${toneCls}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function Progress({ value, goal }: { value: number; goal: number | null | undefined }) {
  if (!goal) return null;
  const p = Math.min(1, value / goal);
  return (
    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100">
      <div className={`h-1.5 rounded-full ${value >= goal ? 'bg-emerald-500' : p > 0.8 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${p * 100}%` }} />
    </div>
  );
}

export function Tag({ kind }: { kind: 'fact' | 'benchmark' | 'assumption' | string }) {
  const map: Record<string, string> = { fact: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200', benchmark: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200', assumption: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' };
  const label: Record<string, string> = { fact: 'Fact · 2025 data', benchmark: 'Sourced benchmark', assumption: 'Assumption' };
  return <span className={`chip ${map[kind] ?? 'bg-slate-100 text-slate-600'}`}>{label[kind] ?? kind}</span>;
}

export function Health({ h }: { h: string }) {
  const map: Record<string, [string, string]> = {
    scale: ['Scale', 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'],
    fix_or_stop: ['Fix or stop', 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'],
    watch: ['Watch', 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'],
    too_early: ['Too early', 'bg-slate-100 text-slate-600'],
  };
  const [l, c] = map[h] ?? [h, 'bg-slate-100 text-slate-600'];
  return <span className={`chip ${c}`}>{l}</span>;
}

export function StageChip({ s }: { s: string }) {
  const map: Record<string, string> = {
    prospecting: 'bg-slate-100 text-slate-700', contacted: 'bg-sky-50 text-sky-700', proposal_sent: 'bg-indigo-50 text-indigo-700', negotiating: 'bg-amber-50 text-amber-800',
    partner_confirmed: 'bg-emerald-50 text-emerald-700', lost: 'bg-rose-50 text-rose-700', withdrawn: 'bg-zinc-100 text-zinc-600',
  };
  return <span className={`chip ${map[s] ?? 'bg-slate-100'}`}>{s.replace('_', ' ')}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>;
}

export async function api(path: string, method: string, body?: any) {
  const r = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? `Request failed (${r.status})`);
  return j;
}
