export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB, getUserBySession } from '@/db/mongodb';
import { createTransporter } from '@/lib/email';

export async function POST(req: NextRequest) {
  // Admin only
  await connectDB();
  const token = req.cookies.get('pm-session')?.value;
  const sessionUser = token ? await getUserBySession(token) : null;
  if (!sessionUser?.is_admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { to } = await req.json();
  const recipient = to || sessionUser.email;

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: recipient,
      subject: '✅ בדיקת מייל — PM System',
      html: `
        <div dir="rtl" style="font-family: Arial, sans-serif; padding: 20px;">
          <h2>✅ המייל עובד!</h2>
          <p>זוהי הודעת בדיקה ממערכת ה-PM.</p>
          <p>אם קיבלת הודעה זו — שליחת המיילים מוגדרת כראוי.</p>
          <hr/>
          <small style="color:#888">נשלח מ: ${process.env.EMAIL_FROM} | שרת: ${process.env.EMAIL_SMTP_HOST}:${process.env.EMAIL_SMTP_PORT}</small>
        </div>
      `,
    });

    return NextResponse.json({ success: true, to: recipient });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
