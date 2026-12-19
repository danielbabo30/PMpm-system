import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';

type Ctx = { params: Promise<{ slug: string; qid: string }> };

// סימון "הושלם" / ביטול סימון
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug, qid } = await params;
  const { done } = await req.json().catch(() => ({}));
  const e = await models().Entity.findOne({ slug });
  const q = e?.questions.id(qid);
  if (!e || !q) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  q.done = !!done;
  q.doneBy = done ? user.name : undefined; q.doneAt = done ? new Date() : undefined;
  await e.save();
  return NextResponse.json({ ok: true });
}

// מחיקה — מי שכתב את השאלה או מנהל
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug, qid } = await params;
  const e = await models().Entity.findOne({ slug });
  const q = e?.questions.id(qid);
  if (!e || !q) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  if (q.createdBy !== user.name && user.is_admin !== 1) return NextResponse.json({ error: 'רק כותב השאלה או מנהל יכולים למחוק' }, { status: 403 });
  q.deleteOne();
  await e.save();
  return NextResponse.json({ ok: true });
}
