import { NextRequest, NextResponse } from 'next/server';
import {
  connectDB,
  TaskChecklistItemModel,
  UserModel,
  NotificationModel,
  getNextId,
  getUserBySession,
} from '@/db/mongodb';

type Params = { params: Promise<{ id: string; itemId: string }> };

function formatItem(item: any) {
  return {
    id: item.id,
    task_id: item.task_id,
    title: item.title,
    description: item.description ?? null,
    completed: item.completed ?? false,
    assignee_ids: Array.isArray(item.assignee_ids) ? item.assignee_ids : [],
    sort_order: item.sort_order ?? 0,
  };
}

async function notify(userId: number, type: string, message: string, link: string) {
  const id = await getNextId('notifications');
  await NotificationModel.create({ id, user_id: userId, type, message, link });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id: taskId, itemId } = await params;
  await connectDB();

  const cookie = req.cookies.get('session')?.value;
  const actor = cookie ? await getUserBySession(cookie) : null;
  const actorName = actor?.name ?? 'מישהו';
  const actorId = actor?.id ?? null;

  const body = await req.json();

  // Fetch current item BEFORE update to compare assignee_ids
  const currentItem = await TaskChecklistItemModel.findOne({ id: Number(itemId) });

  const updates: Record<string, unknown> = {};
  if ('completed' in body) updates.completed = Boolean(body.completed);
  if ('title' in body) updates.title = String(body.title).trim().slice(0, 200);
  if ('description' in body)
    updates.description = body.description ? String(body.description).slice(0, 500) : null;
  if ('assignee_ids' in body)
    updates.assignee_ids = Array.isArray(body.assignee_ids)
      ? body.assignee_ids.map(Number).filter(Boolean)
      : [];

  const item = await TaskChecklistItemModel.findOneAndUpdate(
    { id: Number(itemId) },
    { $set: updates },
    { new: true },
  );
  if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const link = `/?task=${taskId}`;

  // Notify newly added assignees
  if ('assignee_ids' in body && currentItem) {
    const prevIds: number[] = Array.isArray(currentItem.assignee_ids) ? currentItem.assignee_ids : [];
    const newIds: number[] = Array.isArray(updates.assignee_ids) ? (updates.assignee_ids as number[]) : [];
    const added = newIds.filter((uid) => !prevIds.includes(uid) && uid !== actorId);
    for (const userId of added) {
      await notify(userId, 'checklist', `${actorName} תייג אותך בפריט רשימה במשימה #${taskId}`, link);
    }
  }

  // Notify @mentions in description
  if ('description' in body && body.description) {
    const names = (String(body.description).match(/@([^\s@]+)/g) ?? []).map((m: string) => m.slice(1));
    const seen = new Set<number>();
    for (const name of names) {
      const user = await UserModel.findOne({ name });
      if (!user || user.id === actorId || seen.has(user.id)) continue;
      seen.add(user.id);
      await notify(user.id, 'mention', `${actorName} תייג אותך בתיאור פריט רשימה במשימה #${taskId}`, link);
    }
  }

  return NextResponse.json(formatItem(item));
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { itemId } = await params;
  await connectDB();
  await TaskChecklistItemModel.deleteOne({ id: Number(itemId) });
  return NextResponse.json({ success: true });
}
