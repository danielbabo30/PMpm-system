// PUSH-NOTIF — רישום / ביטול רישום של הדפדפן הנוכחי להתראות מערכת.
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, getUserBySession } from '@/db/mongodb';
import { PushSub } from '@/lib/push/db';

async function me(req: NextRequest) {
  await connectDB();
  const t = req.cookies.get('pm-session')?.value;
  return t ? (await getUserBySession(t)) ?? null : null;
}

export async function POST(req: NextRequest) {
  const user = await me(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { subscription } = await req.json().catch(() => ({}));
  const endpoint = subscription?.endpoint, p256dh = subscription?.keys?.p256dh, auth = subscription?.keys?.auth;
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || !p256dh || !auth) return NextResponse.json({ error: 'מנוי לא תקין' }, { status: 400 });
  // אותו מכשיר יכול לעבור בין משתמשים: ה-endpoint ייחודי ומשויך למשתמש האחרון שנרשם
  await PushSub().updateOne({ endpoint }, { $set: { user_id: user.id, p256dh, auth, userAgent: (req.headers.get('user-agent') ?? '').slice(0, 200) } }, { upsert: true });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await me(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { endpoint } = await req.json().catch(() => ({}));
  if (typeof endpoint === 'string') await PushSub().deleteOne({ endpoint, user_id: user.id });
  return NextResponse.json({ ok: true });
}
