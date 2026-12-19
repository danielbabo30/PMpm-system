// PUSH-NOTIF — המפתח הציבורי להרשמה (נדרש בדפדפן). enabled=false כשלא הוגדרו מפתחות.
import { NextResponse } from 'next/server';
export async function GET() {
  const key = process.env.VAPID_PUBLIC_KEY;
  return NextResponse.json({ enabled: !!(key && process.env.VAPID_PRIVATE_KEY), key: key ?? null });
}
