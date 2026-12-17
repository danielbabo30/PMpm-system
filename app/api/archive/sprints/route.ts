export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, SprintModel, TaskModel } from '@/db/mongodb';

export async function POST(req: NextRequest) {
  await connectDB();
  const body = await req.json();

  const sprintNumber = body.sprint_number !== '' && body.sprint_number != null ? Number(body.sprint_number) : null;
  const name = String(body.name || '').trim() || (sprintNumber != null ? `ספרינט ${sprintNumber}` : '');
  if (!name) return NextResponse.json({ error: 'חסר שם או מספר ספרינט' }, { status: 400 });

  const taskIds: string[] = Array.isArray(body.task_ids) ? body.task_ids.map(String) : [];

  const maxIdDoc = await SprintModel.findOne({}, { id: 1 }).sort({ id: -1 });
  const minOrderDoc = await SprintModel.findOne({ sprint_order: { $lt: 0 } }, { sprint_order: 1 }).sort({ sprint_order: 1 });

  const sprint = await SprintModel.create({
    id:                 (maxIdDoc?.id ?? 0) + 1,
    sprint_order:       (minOrderDoc?.sprint_order ?? 0) - 1,
    name,
    sprint_number:      sprintNumber,
    start_date:         body.start_date || null,
    code_freeze_date:   body.code_freeze_date || null,
    preprod_date:       body.preprod_date || null,
    prod_date:          body.prod_date || null,
    status:             'completed',
    completed_at:       body.completed_at || new Date().toISOString(),
    task_ids:           taskIds,
  });

  if (taskIds.length) {
    await TaskModel.updateMany(
      { _id: { $in: taskIds }, is_archived: 1 },
      { $set: { archived_sprint_id: sprint.id } },
    );
  }

  return NextResponse.json({ success: true, id: sprint.id });
}

export async function GET() {
  await connectDB();

  const sprints = await SprintModel.find(
    { sprint_order: { $lt: 0 } },
    { __v: 0, _id: 0 },
  ).sort({ sprint_order: 1 }); // most recently closed first

  const result = await Promise.all(
    sprints.map(async (sprint) => {
      const taskCount = await TaskModel.countDocuments({
        $or: [
          { archived_sprint_id: sprint.id, is_archived: 1 },
          { _id: { $in: sprint.task_ids ?? [] } },
        ],
      });
      return {
        id: sprint.id,
        sprint_order: sprint.sprint_order,
        name: sprint.name,
        start_date: sprint.start_date ?? null,
        code_freeze_date: sprint.code_freeze_date ?? null,
        preprod_date: sprint.preprod_date ?? null,
        prod_date: sprint.prod_date ?? null,
        testing_start_date: sprint.testing_start_date ?? null,
        testing_end_date: sprint.testing_end_date ?? null,
        qa_date: sprint.qa_date ?? null,
        status: sprint.status,
        completed_at: sprint.completed_at ?? null,
        sprint_number: sprint.sprint_number ?? null,
        updated_at: sprint.updated_at,
        task_count: taskCount,
      };
    }),
  );

  return NextResponse.json(result);
}
