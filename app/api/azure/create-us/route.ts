// AZURE-DEV-BTN (experimental) — delete this whole folder (app/api/azure) to revert
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, SprintModel, getUserBySession, recordHistory } from '@/db/mongodb';

const ORG_URL = process.env.AZURE_DEVOPS_ORG_URL ?? 'https://dev.azure.com/eladdigitaldevops';
const PROJECT = process.env.AZURE_DEVOPS_PROJECT ?? 'MOD-Sapakim';
const WI_TYPE = process.env.AZURE_DEVOPS_WORK_ITEM_TYPE ?? 'Product Backlog Item';
const PAT     = process.env.AZURE_DEVOPS_PAT;

const SPRINT_ORDER: Record<string, number> = { 'Current Sprint': 0, 'Next Sprint': 1, 'Sprint After Next': 2 };

/** Find the Azure iteration path matching the task's sprint number ("ספרינט 127 29.11.26-13.12.26"). */
async function resolveIterationPath(task: { status?: string; sprint_plan?: string | null }, authHeader: string): Promise<{ path?: string; warning?: string }> {
  const key = task.status && task.status in SPRINT_ORDER ? task.status
            : task.sprint_plan && task.sprint_plan in SPRINT_ORDER ? task.sprint_plan
            : null;
  if (!key) return { warning: 'המשימה לא משויכת לספרינט — הטיקט נוצר בלי Iteration' };

  const sprint = await SprintModel.findOne({ sprint_order: SPRINT_ORDER[key] }).lean<{ name?: string; sprint_number?: number | null }>();
  const num = /^\d+$/.test((sprint?.name ?? '').trim()) ? (sprint!.name as string).trim() : sprint?.sprint_number != null ? String(sprint.sprint_number) : null;
  if (!num) return { warning: 'לא נמצא מספר ספרינט — הטיקט נוצר בלי Iteration' };

  try {
    const r = await fetch(`${ORG_URL}/${encodeURIComponent(PROJECT)}/_apis/wit/classificationnodes/iterations?$depth=2&api-version=7.1`, { headers: { Authorization: authHeader } });
    if (!r.ok) return { warning: 'לא ניתן לקרוא את רשימת הספרינטים מ-Azure — הטיקט נוצר בלי Iteration' };
    const root = await r.json();
    const match = (root.children ?? []).find((c: { name: string }) => new RegExp(`^ספרינט\\s+${num}(\\D|$)`).test(c.name));
    if (!match) return { warning: `לא נמצא ספרינט ${num} ב-Azure — הטיקט נוצר בלי Iteration` };
    return { path: `${root.name}\\${match.name}` };
  } catch {
    return { warning: 'שגיאה בקריאת ספרינטים מ-Azure — הטיקט נוצר בלי Iteration' };
  }
}

export async function POST(req: NextRequest) {
  await connectDB();

  const token = req.cookies.get('pm-session')?.value;
  const user = token ? await getUserBySession(token) : null;
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!PAT) {
    return NextResponse.json(
      { error: 'חסר AZURE_DEVOPS_PAT ב-.env.local (Personal Access Token עם הרשאת Work Items: Read & write)' },
      { status: 500 },
    );
  }

  const { taskId } = await req.json().catch(() => ({}));
  if (!taskId) return NextResponse.json({ error: 'taskId required' }, { status: 400 });

  const task = await TaskModel.findById(taskId).lean<{ title: string; description?: string | null; us_link?: string | null; status?: string; sprint_plan?: string | null }>();
  if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  if (task.us_link) return NextResponse.json({ error: 'למשימה כבר יש טיקט מקושר' }, { status: 409 });

  // Azure rejects huge payloads: drop inline base64 images from the description
  const description = (task.description ?? '')
    .replace(/<img[^>]*src=["']data:[^"']*["'][^>]*>/gi, '')
    .trim();

  const authHeader = 'Basic ' + Buffer.from(`:${PAT}`).toString('base64');
  const iteration = await resolveIterationPath(task, authHeader);

  // Link back to this task in the PM system (shown under the work item's Links → Hyperlink)
  const appBase = (process.env.APP_URL && !/localhost|127\.0\.0\.1/.test(process.env.APP_URL) ? process.env.APP_URL : req.nextUrl.origin).replace(/\/$/, '');
  const taskUrl = `${appBase}/?task=${encodeURIComponent(taskId)}`;

  const patch = [
    { op: 'add', path: '/fields/System.Title', value: task.title.slice(0, 255) },
    ...(description ? [{ op: 'add', path: '/fields/System.Description', value: description }] : []),
    ...(iteration.path ? [{ op: 'add', path: '/fields/System.IterationPath', value: iteration.path }] : []),
    { op: 'add', path: '/relations/-', value: { rel: 'Hyperlink', url: taskUrl, attributes: { comment: `משימה #${taskId} במערכת PM` } } },
  ];

  const url = `${ORG_URL}/${encodeURIComponent(PROJECT)}/_apis/wit/workitems/$${encodeURIComponent(WI_TYPE)}?api-version=7.1`;
  let azRes: Response;
  try {
    azRes = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json-patch+json',
        Authorization: authHeader,
      },
      body: JSON.stringify(patch),
    });
  } catch {
    return NextResponse.json({ error: 'שגיאת רשת בפנייה ל-Azure DevOps' }, { status: 502 });
  }

  if (!azRes.ok) {
    const raw = await azRes.text().catch(() => '');
    let msg = '';
    try { msg = JSON.parse(raw).message ?? ''; } catch { /* not JSON */ }
    const hint = azRes.status === 401 || azRes.status === 203
      ? 'הטוקן לא תקין או שפג תוקפו'
      : `שגיאה ${azRes.status}${msg ? ' — ' + msg.slice(0, 300) : ''}`;
    return NextResponse.json({ error: `Azure DevOps: ${hint}` }, { status: 502 });
  }

  const wi = await azRes.json();
  const link = `${ORG_URL}/${encodeURIComponent(PROJECT)}/_workitems/edit/${wi.id}`;

  await TaskModel.findByIdAndUpdate(taskId, {
    $set: { us_link: link, us_text: String(wi.id), updated_at: new Date().toISOString() },
  });
  await recordHistory(taskId, user.id, user.name, `נוצר טיקט ב-Azure DevOps (US ${wi.id})`);

  return NextResponse.json({ id: wi.id, url: link, iteration: iteration.path ?? null, warning: iteration.warning ?? null });
}
