import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';

type Ctx = { params: Promise<{ id: string }> };

// שינוי שם אפיק — מתעדכן בכל הישויות ששויכו אליו
export async function PATCH(req: NextRequest, { params }: Ctx) {
  if (!(await requireUser(req))) return unauthorized();
  const { id } = await params;
  const { name } = await req.json().catch(() => ({}));
  const clean = String(name ?? '').trim();
  if (!clean) return NextResponse.json({ error: 'יש להזין שם אפיק' }, { status: 400 });
  const { Track, Entity } = models();
  const t = await Track.findById(id).catch(() => null);
  if (!t) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  if (clean !== t.name && await Track.exists({ name: clean })) return NextResponse.json({ error: 'אפיק בשם הזה כבר קיים' }, { status: 409 });
  await Entity.updateMany({ track: t.name }, { $set: { track: clean } });
  await Entity.updateMany({ extraTracks: t.name }, { $set: { 'extraTracks.$[x]': clean } }, { arrayFilters: [{ x: t.name }] });
  t.name = clean; await t.save();
  return NextResponse.json({ ok: true });
}

// מחיקה — רק לאפיק ריק (שאף ישות לא משויכת אליו)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  if (!(await requireUser(req))) return unauthorized();
  const { id } = await params;
  const { Track, Entity } = models();
  const t = await Track.findById(id).catch(() => null);
  if (!t) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  const n = await Entity.countDocuments({ $or: [{ track: t.name }, { extraTracks: t.name }] });
  if (n > 0) return NextResponse.json({ error: `לא ניתן למחוק: ${n} ישויות משויכות לאפיק` }, { status: 409 });
  await t.deleteOne();
  return NextResponse.json({ ok: true });
}
