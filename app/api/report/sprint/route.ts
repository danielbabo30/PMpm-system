export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, SprintModel, TaskModel, formatTask } from '@/db/mongodb';

/**
 * GET /api/report/sprint?sprint=current|<archived sprint id>
 *  - current (default): live state of the running sprint (+ next sprint + backlog)
 *  - <id>: summary of a closed sprint (done / carried over) + the new current sprint planning
 * Always returns the list of closed sprints so the UI can offer a selector.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatSprint(s: any) {
  if (!s) return null;
  return {
    id: s.id,
    sprint_order: s.sprint_order,
    name: s.name,
    start_date: s.start_date ?? null,
    code_freeze_date: s.code_freeze_date ?? null,
    preprod_date: s.preprod_date ?? null,
    prod_date: s.prod_date ?? null,
    testing_start_date: s.testing_start_date ?? null,
    testing_end_date: s.testing_end_date ?? null,
    qa_date: s.qa_date ?? null,
    status: s.status,
    completed_at: s.completed_at ?? null,
    sprint_number: s.sprint_number ?? null,
    updated_at: s.updated_at,
  };
}

export async function GET(req: NextRequest) {
  await connectDB();

  const param = req.nextUrl.searchParams.get('sprint') ?? 'current';

  // Closed sprints, most recently closed first (archived sprints get ever-lower sprint_order)
  const closedRaw = await SprintModel.find({ sprint_order: { $lt: 0 } }).sort({ sprint_order: 1 });
  const closedSprints = closedRaw.map(formatSprint);

  const currentSprint = formatSprint(await SprintModel.findOne({ sprint_order: 0 }));
  const nextSprint    = formatSprint(await SprintModel.findOne({ sprint_order: 1 }));

  const fmt = async (raw: unknown[]) => Promise.all(raw.map((t) => formatTask(t as never)));
  const devOpen = { responsible_team: 'Development', is_archived: 0 };

  const backlogTasks = await fmt(
    await TaskModel.find({ status: 'Awaiting Dev', ...devOpen }).sort({ sort_order: 1, sequence: 1 }),
  );

  // ── Closed sprint summary ────────────────────────────────────────────────
  if (param !== 'current') {
    const id = param === 'latest' ? closedRaw[0]?.id : Number(param);
    const completed = closedRaw.find((s) => s.id === id);
    if (completed) {
      const isLatest = closedRaw[0]?.id === completed.id;
      const doneTasks = await fmt(
        await TaskModel.find({ archived_sprint_id: completed.id, is_archived: 1 }).sort({ sequence: 1 }),
      );
      const wipTasks = await fmt(
        await TaskModel.find({ wip_from_sprint_id: completed.id, is_archived: 0 }).sort({ sequence: 1 }),
      );
      // Right after closing, "Current Sprint" holds the tasks planned for the new current sprint
      const planningTasks = isLatest
        ? await fmt(await TaskModel.find({ status: 'Current Sprint', ...devOpen }).sort({ sort_order: 1, sequence: 1 }))
        : [];
      return NextResponse.json({
        mode: 'closed',
        sprint: formatSprint(completed),
        currentSprint,
        nextSprint,
        closedSprints,
        doneTasks,
        wipTasks,
        planningTasks,
        currentTasks: [],
        nextSprintTasks: [],
        backlogTasks,
      });
    }
  }

  // ── Live state of the current sprint ─────────────────────────────────────
  const currentTasks = await fmt(
    await TaskModel.find({ status: 'Current Sprint', ...devOpen }).sort({ sort_order: 1, sequence: 1 }),
  );
  const nextSprintTasks = await fmt(
    await TaskModel.find({ status: 'Next Sprint', ...devOpen }).sort({ sort_order: 1, sequence: 1 }),
  );

  return NextResponse.json({
    mode: 'current',
    sprint: currentSprint,
    currentSprint,
    nextSprint,
    closedSprints,
    doneTasks: [],
    wipTasks: [],
    planningTasks: [],
    currentTasks,
    nextSprintTasks,
    backlogTasks,
  });
}
