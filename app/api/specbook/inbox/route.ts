import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';

// "תור משימות ללא אפיון"
export async function GET(req: NextRequest) {
  if (!(await requireUser(req))) return unauthorized();
  const items = await models().Inbox.find({ dismissed: false }).sort({ createdAt: -1 }).limit(100).lean();
  return NextResponse.json({ items });
}

// סגירת פריט בתור ("לא נדרש אפיון") או שיוך לאפיון קיים
export async function POST(req: NextRequest) {
  if (!(await requireUser(req))) return unauthorized();
  const { workItemId, action, slug } = await req.json().catch(() => ({}));
  const { Inbox, Entity } = models();
  const item = await Inbox.findOne({ workItemId });
  if (!item) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  if (action === 'assign') {
    const e = await Entity.findOne({ slug });
    if (!e) return NextResponse.json({ error: 'האפיון לא נמצא' }, { status: 404 });
    e.azureWorkItems.push({ id: item.workItemId, title: item.title, state: item.state, url: item.url });
    e.needsSpecReview = true; e.reviewReason = `משימה #${item.workItemId} — ${item.title}`;
    await e.save();
    await item.deleteOne();
  } else {
    item.dismissed = true; await item.save();
  }
  return NextResponse.json({ ok: true });
}
