import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, getUserBySession } from '@/db/mongodb';

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await connectDB();

    const token = req.cookies.get('pm-session')?.value;
    const user = token ? await getUserBySession(token) : null;
    if (!user) return NextResponse.json({ ok: true }); // not logged in — ignore

    await TaskModel.findByIdAndUpdate(id, { $pull: { unread_for: user.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/tasks/[id]/view]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
