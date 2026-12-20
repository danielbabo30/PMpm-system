// TEAMS-NOTIF — שליחת התראה אישית ל-Microsoft Teams דרך Power Automate.
// אם TEAMS_WEBHOOK_URL לא מוגדר — הכל מושבת בשקט. הכתובת היא סוד: רק במשתני סביבה, לעולם לא בקוד.
import { UserModel } from '@/db/mongodb';

export async function teamsForNotification(n: { user_id?: number; message?: string; link?: string | null }) {
  const url = process.env.TEAMS_WEBHOOK_URL;
  if (!url || !n.user_id || !n.message) return;
  try {
    const user = await UserModel.findOne({ id: n.user_id }, { email: 1, teams_notify: 1 }).lean<{ email?: string; teams_notify?: boolean }>();
    if (!user?.email || user.teams_notify !== true) return; // רק למי שהפעיל במפורש
    const base = (process.env.APP_URL || 'https://dbpm-mod.vercel.app').replace(/\/$/, '');
    const link = n.link ? (n.link.startsWith('http') ? n.link : base + (n.link.startsWith('/') ? '' : '/') + n.link) : base;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient: user.email, message: n.message, link }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.warn('[teams] webhook failed', res.status);
  } catch (e) { console.warn('[teams] error', (e as Error).message); }
}
