export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB, SprintModel, TaskModel } from '@/db/mongodb';

// Archived tasks that don't belong to any archived sprint record
export async function GET() {
  await connectDB();

  const archivedSprints = await SprintModel.find({ sprint_order: { $lt: 0 } }, { id: 1, task_ids: 1 });
  const sprintIds = archivedSprints.map((s: { id: number }) => s.id);
  const claimed = new Set<string>(archivedSprints.flatMap((s: { task_ids?: string[] }) => s.task_ids ?? []));

  const tasks = await TaskModel.find(
    { is_archived: 1, archived_sprint_id: { $nin: sprintIds } },
    { title: 1, sequence: 1, responsible_team: 1 },
  ).sort({ sequence: 1 });

  return NextResponse.json(
    tasks
      .filter((t: { _id: string }) => !claimed.has(String(t._id)))
      .map((t: { _id: string; title: string; responsible_team: string }) => ({
        id: t._id, title: t.title, responsible_team: t.responsible_team,
      })),
  );
}
