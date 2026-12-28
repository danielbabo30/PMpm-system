export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, getUserBySession } from '@/db/mongodb';
import { checkAccess, homeFor } from '@/lib/access';

// נקרא מה-middleware (שרץ ב-edge ואין לו גישה ל-DB): מחזיר אם ה-session תקף והאם מותר לנתיב המבוקש.
// מדווח רק על המשתמש של העוגייה שנשלחה, ולכן לא חושף מידע על אחרים.
export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get('path') ?? '/';
  const method = req.nextUrl.searchParams.get('method') ?? 'GET';
  await connectDB();
  const token = req.cookies.get('pm-session')?.value;
  const user = token ? await getUserBySession(token) : undefined;
  if (!user) return NextResponse.json({ status: 'unauthenticated' });
  return NextResponse.json({ status: checkAccess(user, path, method), home: homeFor(user) });
}
