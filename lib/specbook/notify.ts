// תיוג אנשים (@) → התראה במערכת ההתראות הקיימת (פעמון + טוסט, מתרענן כל 15 שניות).
import { NotificationModel, UserModel, getNextId } from '@/db/mongodb';

/** מאמת מזהי משתמשים מול ה-DB ומחזיר את השמות האמיתיים (לא סומכים על מה שהלקוח שלח) */
export async function resolveMentions(ids: unknown): Promise<{ id: number; name: string }[]> {
  if (!Array.isArray(ids)) return [];
  const nums = [...new Set(ids.map(Number).filter(Number.isFinite))].slice(0, 20);
  if (!nums.length) return [];
  const users = await UserModel.find({ id: { $in: nums } }, { id: 1, name: 1 }).lean<{ id: number; name: string }[]>();
  return users.map(u => ({ id: u.id, name: u.name }));
}

/**
 * שולח התראה לכל מתויג. בסביבת פיתוח מבודדת (SPECBOOK_DB_NAME שונה מ-pmdb) ההתראות הולכות רק למי שביצע
 * את הפעולה (בדיקה עצמית), כדי לא לשלוח התראות אמיתיות לעמיתים עם קישור לגרסת פיתוח.
 * SPECBOOK_NOTIFY_ALL=1 מבטל את ההגנה.
 */
export async function notifyMentions(opts: { mentions: { id: number; name: string }[]; actor: { id: number; name: string }; slug: string; title: string; qid: string; kind: 'question' | 'reply' }) {
  const name = process.env.SPECBOOK_DB_NAME;
  const isolated = !!name && name !== 'pmdb' && process.env.SPECBOOK_NOTIFY_ALL !== '1';
  const targets = opts.mentions.filter(m => (isolated ? m.id === opts.actor.id : (m.id !== opts.actor.id || process.env.NOTIFY_SELF === '1')));
  for (const m of targets) {
    const id = await getNextId('notifications');
    await NotificationModel.create({
      id, user_id: m.id, type: 'mention',
      message: `${opts.actor.name} תייג אותך ${opts.kind === 'reply' ? 'בתגובה לשאלה' : 'בשאלה'} באפיון "${opts.title}"`,
      link: `/specbook/${opts.slug}?q=${opts.qid}`,
    });
  }
  return targets.length;
}
