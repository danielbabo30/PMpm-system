export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB, SprintModel } from '@/db/mongodb';
import { ensureSprintNames } from '@/lib/sprintNames';

export async function GET() {
  await connectDB();
  // keep active sprints numbered (127, 128, 129 …) — replaces old "ספרינט חדש" placeholders
  await ensureSprintNames();

  const sprints = await SprintModel.find(
    { sprint_order: { $gte: 0 } },
    { __v: 0, _id: 0 },
  ).sort({ sprint_order: 1 });

  return NextResponse.json(sprints);
}
