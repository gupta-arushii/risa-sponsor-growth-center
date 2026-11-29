import { handle, bad, isDate } from '@/lib/http';
import { q, tx, audit, newId } from '@/lib/db';
export const dynamic = 'force-dynamic';
const STATUSES = ['todo', 'in_progress', 'done'];
const PRIORITIES = ['high', 'medium', 'low'];
export async function GET() { return handle(async () => ({ tasks: await q('select * from tasks order by created_at desc') })); }
export async function POST(req: Request) {
  return handle(async () => {
    const b = await req.json();
    if (!b?.title || !String(b.title).trim()) bad('Title is required.');
    const owner = b.owner_id ? (await q('select * from team where owner_id=$1', [b.owner_id]))[0] : null;
    if (b.owner_id && !owner) bad('Unknown owner.');
    if (b.due_date && !isDate(b.due_date)) bad('due_date must be YYYY-MM-DD.');
    const id = newId('TK');
    const actor = b.created_by === 'copilot' ? 'copilot (confirmed by user)' : 'user';
    return await tx(async (c) => {
      const r = await c.query(`insert into tasks (task_id,title,description,owner_id,owner_name,due_date,status,priority,related_type,related_id,created_by) values ($1,$2,$3,$4,$5,$6,'todo',$7,$8,$9,$10) returning *`,
        [id, String(b.title).slice(0, 200), b.description ?? '', owner?.owner_id ?? null, owner?.owner_name ?? null, b.due_date || null, PRIORITIES.includes(b.priority) ? b.priority : 'medium', b.related_type ?? null, b.related_id ?? null, b.created_by === 'copilot' ? 'copilot' : 'user']);
      await audit(c, actor, 'create_task', 'task', id, { title: b.title, owner: owner?.owner_name, due_date: b.due_date, related: [b.related_type, b.related_id] });
      return { task: r.rows[0] };
    });
  });
}
export async function PATCH(req: Request) {
  return handle(async () => {
    const b = await req.json();
    const cur = (await q('select * from tasks where task_id=$1', [b?.task_id]))[0];
    if (!cur) bad('Task not found.');
    if (b.status && !STATUSES.includes(b.status)) bad('Invalid status.');
    if (b.priority && !PRIORITIES.includes(b.priority)) bad('Invalid priority.');
    if (b.due_date && !isDate(b.due_date)) bad('due_date must be YYYY-MM-DD.');
    let owner: any = null;
    if (b.owner_id) { owner = (await q('select * from team where owner_id=$1', [b.owner_id]))[0]; if (!owner) bad('Unknown owner.'); }
    return await tx(async (c) => {
      const r = await c.query(`update tasks set title=coalesce($2,title), description=coalesce($3,description), status=coalesce($4,status), priority=coalesce($5,priority), due_date=coalesce($6,due_date), owner_id=coalesce($7,owner_id), owner_name=coalesce($8,owner_name), updated_at=now() where task_id=$1 returning *`,
        [cur.task_id, b.title ?? null, b.description ?? null, b.status ?? null, b.priority ?? null, b.due_date ?? null, owner?.owner_id ?? null, owner?.owner_name ?? null]);
      await audit(c, 'user', 'update_task', 'task', cur.task_id, { changes: { status: b.status, priority: b.priority, due_date: b.due_date, owner: owner?.owner_name, title: b.title } });
      return { task: r.rows[0] };
    });
  });
}
export async function DELETE(req: Request) {
  return handle(async () => {
    const id = new URL(req.url).searchParams.get('id');
    const cur = (await q('select * from tasks where task_id=$1', [id]))[0];
    if (!cur) bad('Task not found.');
    await tx(async (c) => { await c.query('delete from tasks where task_id=$1', [id]); await audit(c, 'user', 'delete_task', 'task', id, { title: cur.title }); });
    return { ok: true };
  });
}
