import { NextRequest, NextResponse } from 'next/server';
import { connectDB, SprintModel, TaskModel } from '@/db/mongodb';

/**
 * POST /api/sprints/complete
 * Body: { decisions: { [taskId: string]: 'done' | 'next' | 'backlog' | 'keep' } }
 *
 * Steps:
 * 1. Apply per-task decisions (archive / move to Next Sprint / move to Awaiting Dev)
 * 2. Roll over task statuses: Next Sprint → Current Sprint, Sprint After Next → Next Sprint
 * 3. Rotate sprint objects:
 *    - Current (order=0) → park temporarily at order=99, then reset and move to order=2
 *    - Next (order=1) → order=0
 *    - Sprint After Next (order=2) → order=1
 */
export async function POST(req: NextRequest) {
  await connectDB();

  const body = await req.json();
  const decisions: Record<string, 'done' | 'next' | 'backlog' | 'keep'> = body.decisions ?? {};

  const currentSprint = await SprintModel.findOne({ sprint_order: 0 });
  if (!currentSprint) {
    return NextResponse.json({ error: 'No active current sprint' }, { status: 404 });
  }

  // 1. Apply task decisions
  for (const [taskId, decision] of Object.entries(decisions)) {
    if (decision === 'done') {
      await TaskModel.updateOne(
        { _id: taskId },
        { $set: { is_archived: 1, archived_sprint_id: currentSprint.id, status: 'Done' } },
      );
    } else if (decision === 'next') {
      await TaskModel.updateOne(
        { _id: taskId },
        { $set: { status: 'Next Sprint', wip_from_sprint_id: currentSprint.id } },
      );
    } else if (decision === 'backlog') {
      await TaskModel.updateOne(
        { _id: taskId },
        { $set: { status: 'Awaiting Dev' } },
      );
    }
    // 'keep' → stays as Current Sprint, will become current again after rotation
  }

  // 2. Roll over task statuses
  await TaskModel.updateMany(
    { status: 'Next Sprint', is_archived: 0 },
    { $set: { status: 'Current Sprint' } },
  );
  await TaskModel.updateMany(
    { status: 'Sprint After Next', is_archived: 0 },
    { $set: { status: 'Next Sprint' } },
  );

  // 3. Rotate sprint objects
  // Park current at a temp order to avoid unique index conflicts
  await SprintModel.updateOne(
    { id: currentSprint.id },
    { $set: { sprint_order: 99 } },
  );

  // Promote next → current, sprint-after-next → next
  await SprintModel.updateOne({ sprint_order: 1 }, { $set: { sprint_order: 0 } });
  await SprintModel.updateOne({ sprint_order: 2 }, { $set: { sprint_order: 1 } });

  // Reset old current and place it as the new Sprint After Next
  await SprintModel.updateOne(
    { id: currentSprint.id },
    {
      $set: {
        sprint_order:        2,
        name:                'ספרינט חדש',
        start_date:          null,
        code_freeze_date:    null,
        preprod_date:        null,
        prod_date:           null,
        testing_start_date:  null,
        testing_end_date:    null,
        qa_date:             null,
        sprint_number:       null,
        status:              'active',
        completed_at:        null,
        updated_at:          new Date().toISOString(),
      },
    },
  );

  return NextResponse.json({ success: true });
}
