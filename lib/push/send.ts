// PUSH-NOTIF — שליחת Web Push. אם מפתחות VAPID לא מוגדרים — הכל מושבת בשקט.
import * as webpush from 'web-push';
import { PushSub } from './db';

let ready: boolean | null = null;
export function pushEnabled(): boolean {
  if (ready !== null) return ready;
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (ready = false);
  // subject: כתובת אתר או mailto — נשלח לשירות הדחיפה של הדפדפן. אפשר להגדיר VAPID_SUBJECT=mailto:...
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || process.env.APP_URL || 'https://localhost', pub, priv);
  return (ready = true);
}

export interface PushPayload { title: string; body: string; url?: string; tag?: string }

/** שולח לכל המכשירים הרשומים של המשתמש. מנוי שנפסל (404/410) נמחק. לא זורק שגיאות. */
export async function sendPushToUser(userId: number, payload: PushPayload): Promise<number> {
  if (!pushEnabled()) return 0;
  let sent = 0;
  try {
    const subs = await PushSub().find({ user_id: userId }).lean<{ endpoint: string; p256dh: string; auth: string }[]>();
    await Promise.all(subs.map(async s => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 24, timeout: 5000 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await PushSub().deleteOne({ endpoint: s.endpoint });
        else console.warn('[push] send failed', code ?? (e as Error).message);
      }
    }));
  } catch (e) { console.warn('[push] error', (e as Error).message); }
  return sent;
}

/** נקרא אוטומטית על כל התראה חדשה במערכת (ה-hook ב-db/mongodb.ts) */
export async function pushForNotification(n: { user_id?: number; message?: string; link?: string | null; id?: number }) {
  if (!n.user_id || !n.message) return;
  await sendPushToUser(n.user_id, { title: 'PM System', body: n.message, url: n.link || '/', tag: n.id != null ? `n-${n.id}` : undefined });
}
