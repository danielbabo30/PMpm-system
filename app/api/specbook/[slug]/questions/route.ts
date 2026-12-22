import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { notifyMentions, resolveMentions } from '@/lib/specbook/notify';

// הוספת שאלה לאפיון (מקליק ימני על הטקסט)
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug } = await params;
  const { text, quote, occurrence, section, mentions: mIds } = await req.json().catch(() => ({}));
  const t = String(text ?? '').trim();
  if (!t) return NextResponse.json({ error: 'יש לכתוב שאלה' }, { status: 400 });
  const e = await models().Entity.findOne({ slug });
  if (!e) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  // רק מי שגם מופיע בטקסט כ-@שם נחשב מתויג
  const mentions = (await resolveMentions(mIds)).filter(m => t.includes(`@${m.name}`));
  e.questions.push({ text: t.slice(0, 2000), quote: String(quote ?? '').slice(0, 300), occurrence: Math.max(0, Math.min(1000, Number(occurrence) || 0)), section: String(section ?? '').slice(0, 300), createdBy: user.name, createdAt: new Date(), done: false, mentions });
  await e.save();
  const qid = String(e.questions[e.questions.length - 1]._id);
  await notifyMentions({ mentions, actor: user, slug, title: e.title, qid, kind: 'question' });
  return NextResponse.json({ ok: true });
}
