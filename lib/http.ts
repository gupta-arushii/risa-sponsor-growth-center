import { NextResponse } from 'next/server';
export const json = (data: any, status = 200) => NextResponse.json(data, { status, headers: { 'cache-control': 'no-store' } });
export async function handle(fn: () => Promise<any>) {
  try { return json(await fn()); }
  catch (e: any) {
    const status = e?.status && Number.isInteger(e.status) && e.status >= 400 && e.status < 600 ? e.status : 400;
    return json({ error: String(e?.message ?? e) }, status);
  }
}
export function bad(msg: string): never { throw Object.assign(new Error(msg), { status: 400 }); }
export const isDate = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
/** Timestamp used for edits made "on" an as-of date: 23:59 that day, India time. */
export const asOfStamp = (asOf: string) => `${asOf}T23:59:00+05:30`;
