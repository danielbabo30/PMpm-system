// AZURE-DEV-BTN (experimental) — copies each developer's Azure "Remaining Work" total into the task's BE/FE remaining fields
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, UserModel, getUserBySession, recordHistory } from '@/db/mongodb';
import { fetchAzureChildren, parseUsId } from '@/lib/azureChildren';

const PAT = process.env.AZURE_DEVOPS_PAT;
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export async function POST(req: NextRequest) {
  await connectDB();
  const token = req.cookies.get('pm-session')?.value;
  const user = token ? await getUserBySession(token) : null;
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!PAT) return NextResponse.json({ error: 'חסר AZURE_DEVOPS_PAT ב-.env.local' }, { status: 500 });

  const { taskId } = await req.json().catch(() => ({}));
  const task = taskId ? await TaskModel.findById(taskId).lean<{ us_link?: string | null; us_text?: string | null; backend_dev_id?: number | null; frontend_dev_id?: number | null }>() : null;
  if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  const usId = parseUsId(task);
  if (!usId) return NextResponse.json({ error: 'למשימה אין מספר US' }, { status: 400 });

  let items;
  try { ({ items } = await fetchAzureChildren(usId, PAT)); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'שגיאה ב-Azure' }, { status: 502 }); }

  const totals = new Map<string, number>();
  for (const i of items) if (i.assignee) totals.set(norm(i.assignee), (totals.get(norm(i.assignee)) ?? 0) + (i.remaining ?? 0));

  const devIds = [task.backend_dev_id, task.frontend_dev_id].filter((x): x is number => x != null);
  const users = devIds.length ? await UserModel.find({ id: { $in: devIds } }).lean<{ id: number; name: string }[]>() : [];
  const nameOf = (id?: number | null) => users.find(u => u.id === id)?.name;
  const round = (n: number) => Math.round(n * 100) / 100;

  const set: Record<string, number> = {};
  const applied: { side: 'backend' | 'frontend'; name: string; hours: number }[] = [];
  const skipped: string[] = [];
  const sameDev = task.backend_dev_id != null && task.backend_dev_id === task.frontend_dev_id;

  for (const [side, id] of [['backend', task.backend_dev_id], ['frontend', task.frontend_dev_id]] as const) {
    const name = nameOf(id);
    if (!name) continue;
    const total = totals.get(norm(name));
    if (total === undefined) { skipped.push(`${name} — אין לו משימות ב-Azure`); continue; }
    if (sameDev) { skipped.push(`${name} — מוגדר גם BE וגם FE, לא ברור לאיזה צד לשייך`); break; }
    set[`${side}_remaining`] = round(total);
    applied.push({ side, name, hours: round(total) });
  }
  const devNames = new Set(users.map(u => norm(u.name)));
  for (const n of totals.keys()) if (!devNames.has(n)) skipped.push(`${items.find(i => i.assignee && norm(i.assignee) === n)?.assignee} — לא מפתח BE/FE של המשימה`);

  if (applied.length) {
    await TaskModel.findByIdAndUpdate(taskId, { $set: { ...set, updated_at: new Date().toISOString() } });
    await recordHistory(taskId, user.id, user.name, `עודכן זמן שנותר מ-Azure DevOps: ${applied.map(a => `${a.name} ${a.hours}h`).join(', ')}`);
  }
  return NextResponse.json({ applied, skipped });
}
