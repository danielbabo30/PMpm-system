import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, SprintModel, formatTask } from '@/db/mongodb';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  await connectDB();

  const sprintId = Number((await params).id);
  const sprint = await SprintModel.findOne({ id: sprintId }, { task_ids: 1 });
  const tasks = await TaskModel.find({
    $or: [
      { archived_sprint_id: sprintId, is_archived: 1 },
      { _id: { $in: sprint?.task_ids ?? [] } },
    ],
  }).sort({ sequence: 1 });

  const formatted = await Promise.all(tasks.map((t) => formatTask(t)));
  return NextResponse.json(formatted);
}
