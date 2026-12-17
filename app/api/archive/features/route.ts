import { NextResponse } from 'next/server';
import { connectDB, TaskModel } from '@/db/mongodb';

export async function GET() {
  try {
    await connectDB();
    const tasks = await TaskModel.find(
      {},
      { title: 1, status: 1, responsible_team: 1, is_archived: 1, features: 1, sequence: 1 },
    ).sort({ sequence: 1 });

    return NextResponse.json(
      tasks.map((t: any) => ({
        id: t._id,
        title: t.title,
        status: t.status,
        responsible_team: t.responsible_team,
        is_archived: t.is_archived ?? 0,
        features: t.features ?? [],
      })),
    );
  } catch (err) {
    console.error('[GET /api/archive/features]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
