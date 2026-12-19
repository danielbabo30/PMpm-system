import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { notifyMentions, resolveMentions } from '@/lib/specbook/notify';

type Ctx = { params: Promise<{ slug: string; qid: string }> };

// תגובה לשאלה (עם אפשרות לתייג אנשים)
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug, qid } = await params;
  const { text, mentions: mIds } = await req.json().catch(() => ({}));
  const t = String(text ?? '').trim();
  if (!t) return NextResponse.json({ error: 'יש לכתוב תגובה' }, { status: 400 });
  const e = await models().Entity.findOne({ slug });
  const q = e?.questions.id(qid);
  if (!e || !q) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  const mentions = (await resolveMentions(mIds)).filter(m => t.includes(`@${m.name}`));
  q.replies.push({ text: t.slice(0, 2000), createdBy: user.name, createdAt: new Date(), mentions });
  await e.save();
  await notifyMentions({ mentions, actor: user, slug, title: e.title, qid, kind: 'reply' });
  return NextResponse.json({ ok: true });
}

// מחיקת תגובה: ?rid=... (כותב התגובה או מנהל)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug, qid } = await params;
  const rid = req.nextUrl.searchParams.get('rid') ?? '';
  const e = await models().Entity.findOne({ slug });
  const r = e?.questions.id(qid)?.replies.id(rid);
  if (!e || !r) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  if (r.createdBy !== user.name && user.is_admin !== 1) return NextResponse.json({ error: 'רק כותב התגובה או מנהל יכולים למחוק' }, { status: 403 });
  r.deleteOne();
  await e.save();
  return NextResponse.json({ ok: true });
}
