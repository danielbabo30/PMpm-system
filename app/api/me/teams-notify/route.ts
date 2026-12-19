export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, getUserBySession, UserModel } from '@/db/mongodb';

// העדפת המשתמש: לקבל התראות גם ל-Microsoft Teams (ברירת מחדל: כבוי)
async function currentUserId(req: NextRequest): Promise<number | null> {
  await connectDB();
  const token = req.cookies.get('pm-session')?.value;
  if (!token) return null;
  const user = await getUserBySession(token);
  return user ? user.id : null;
}

export async function GET(req: NextRequest) {
  const id = await currentUserId(req);
  if (id == null) return NextResponse.json(null, { status: 401 });
  const u = await UserModel.findOne({ id }, { teams_notify: 1 }).lean<{ teams_notify?: boolean }>();
  return NextResponse.json({ available: !!process.env.TEAMS_WEBHOOK_URL, enabled: u?.teams_notify === true });
}

export async function PUT(req: NextRequest) {
  const id = await currentUserId(req);
  if (id == null) return NextResponse.json(null, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const enabled = body?.enabled === true;
  await UserModel.updateOne({ id }, { $set: { teams_notify: enabled } });
  return NextResponse.json({ enabled });
}
