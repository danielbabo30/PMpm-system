import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskChecklistItemModel, getNextId } from '@/db/mongodb';

type Params = { params: Promise<{ id: string }> };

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

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  await connectDB();
  const items = await TaskChecklistItemModel.find({ task_id: id }).sort({ sort_order: 1, id: 1 });
  return NextResponse.json(items.map(formatItem));
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  await connectDB();
  const body = await req.json();
  const title = String(body.title ?? '').trim().slice(0, 200);
  if (!title) return NextResponse.json({ error: 'title required' }, { status: 400 });
  const count = await TaskChecklistItemModel.countDocuments({ task_id: id });
  const itemId = await getNextId('checklist_items');
  const item = await TaskChecklistItemModel.create({
    id: itemId,
    task_id: id,
    title,
    description: body.description ? String(body.description).slice(0, 500) : null,
    completed: false,
    assignee_ids: [],
    sort_order: count,
  });
  return NextResponse.json(formatItem(item));
}
