// AZURE-DEV-BTN (experimental) — lists the child work items (tasks) of the US linked to a PM task
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, getUserBySession } from '@/db/mongodb';
import { fetchAzureChildren, parseUsId } from '@/lib/azureChildren';

const PAT     = process.env.AZURE_DEVOPS_PAT;

export async function GET(req: NextRequest) {
  await connectDB();
  const token = req.cookies.get('pm-session')?.value;
  const user = token ? await getUserBySession(token) : null;
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!PAT) return NextResponse.json({ error: 'חסר AZURE_DEVOPS_PAT ב-.env.local' }, { status: 500 });

  const taskId = req.nextUrl.searchParams.get('taskId');
  if (!taskId) return NextResponse.json({ error: 'taskId required' }, { status: 400 });
  const task = await TaskModel.findById(taskId).lean<{ us_link?: string | null; us_text?: string | null }>();
  if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 });

  const usId = parseUsId(task);
  if (!usId) return NextResponse.json({ error: 'למשימה אין מספר US' }, { status: 400 });
  try {
    const { usTitle, items } = await fetchAzureChildren(usId, PAT);
    return NextResponse.json({ usId, usTitle, items });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'שגיאת רשת בפנייה ל-Azure DevOps' }, { status: 502 });
  }
}
