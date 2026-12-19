import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';

// "סמן אפיון כעדכני": מאפס את הדגל, שומר מי ומתי, ומוסיף שורה ל-Changelog
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug } = await params;
  const { Entity } = models();
  const e = await Entity.findOne({ slug });
  if (!e) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  const reason = e.reviewReason;
  e.needsSpecReview = false; e.reviewReason = '';
  e.lastReviewedBy = user.name; e.lastReviewedAt = new Date();
  e.reviewEvents.push({ at: new Date(), by: user.name, note: `סומן כעדכני${reason ? ` (${reason})` : ''}` });
  await e.save();
  return NextResponse.json({ ok: true });
}
