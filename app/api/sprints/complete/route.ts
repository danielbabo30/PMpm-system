import { NextRequest, NextResponse } from 'next/server';
import { connectDB, SprintModel, TaskModel } from '@/db/mongodb';
import { ensureSprintNames, nextSprintName } from '@/lib/sprintNames';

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
  // Preprod release date is mandatory — it is recorded on the archived sprint (sprint log / versions)
  const preprodDate = String(body.preprod_date ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(preprodDate)) {
    return NextResponse.json({ error: 'חובה למלא תאריך עלייה לפרפרוד' }, { status: 400 });
  }

  // Every task still in the current sprint needs an explicit decision (nothing is assumed "done")
  const VALID = ['done', 'next', 'backlog', 'keep'];
  const openTasks = await TaskModel.find({ status: 'Current Sprint', is_archived: 0 }, { _id: 1 });
  const missing = openTasks.filter((t: { _id: string }) => !VALID.includes(decisions[String(t._id)]));
  if (missing.length) {
    return NextResponse.json(
      { error: `יש לבחור סטטוס ל-${missing.length} משימות לפני סיום הספרינט` },
      { status: 400 },
    );
  }

  await ensureSprintNames();
  const currentSprint = await SprintModel.findOne({ sprint_order: 0 });
  if (!currentSprint) {
    return NextResponse.json({ error: 'No active current sprint' }, { status: 404 });
  }

  // 0. Create a permanent archive record for the sprint being closed
  const plannedIds: string[] = (
    await TaskModel.find({ sprint_plan: 'Current Sprint', is_archived: 0 }, { _id: 1 })
  ).map((t: { _id: string }) => String(t._id));
  const sprintTaskIds = Array.from(new Set([...Object.keys(decisions), ...plannedIds]));

  const maxIdDoc = await SprintModel.findOne({}, { id: 1 }).sort({ id: -1 });
  const minOrderDoc = await SprintModel.findOne({ sprint_order: { $lt: 0 } }, { sprint_order: 1 }).sort({ sprint_order: 1 });
  const archivedSprint = await SprintModel.create({
    id:                 (maxIdDoc?.id ?? 0) + 1,
    sprint_order:       (minOrderDoc?.sprint_order ?? 0) - 1,
    name:               currentSprint.name,
    start_date:         currentSprint.start_date ?? null,
    code_freeze_date:   currentSprint.code_freeze_date ?? null,
    preprod_date:       preprodDate,
    prod_date:          currentSprint.prod_date ?? null,
    testing_start_date: currentSprint.testing_start_date ?? null,
    testing_end_date:   currentSprint.testing_end_date ?? null,
    qa_date:            currentSprint.qa_date ?? null,
    sprint_number:      currentSprint.sprint_number ?? null,
    status:             'completed',
    completed_at:       new Date().toISOString(),
    task_ids:           sprintTaskIds,
  });

  // 1. Apply task decisions
  for (const [taskId, decision] of Object.entries(decisions)) {
    if (decision === 'done') {
      await TaskModel.updateOne(
        { _id: taskId },
        { $set: { is_archived: 1, archived_sprint_id: archivedSprint.id, status: 'Done' } },
      );
    } else if (decision === 'next') {
      await TaskModel.updateOne(
        { _id: taskId },
        { $set: { status: 'Next Sprint', wip_from_sprint_id: currentSprint.id } },
      );
      await TaskModel.updateOne({ _id: taskId, sprint_span: { $gt: 1 } }, { $inc: { sprint_span: -1 } });
    } else if (decision === 'backlog') {
      await TaskModel.updateOne(
        { _id: taskId },
        { $set: { status: 'Awaiting Dev' } },
      );
    }
    else if (decision === 'keep') {
      await TaskModel.updateOne({ _id: taskId, sprint_span: { $gt: 1 } }, { $inc: { sprint_span: -1 } });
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

  // Reset old current and place it as the new Sprint After Next.
  // Its name is the running number after the highest sprint that exists (e.g. 127 closes → 130).
  const newName = await nextSprintName();
  await SprintModel.updateOne(
    { id: currentSprint.id },
    {
      $set: {
        sprint_order:        2,
        name:                newName,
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
