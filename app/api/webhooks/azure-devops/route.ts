import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { models } from '@/lib/specbook/db';
import { wiUrl } from '@/lib/specbook/azure';

// Service Hook של Azure DevOps: workitem.created / workitem.updated.
// אימות: SPECBOOK_WEBHOOK_SECRET ב-header בשם X-Webhook-Secret (או סיסמת Basic Auth).
function authorized(req: NextRequest): boolean {
  const secret = process.env.SPECBOOK_WEBHOOK_SECRET;
  if (!secret) return false;
  let got = req.headers.get('x-webhook-secret') ?? '';
  const basic = req.headers.get('authorization');
  if (!got && basic?.startsWith('Basic ')) got = Buffer.from(basic.slice(6), 'base64').toString().split(':').slice(1).join(':');
  const a = Buffer.from(got), b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const strip = (s: string) => s.replace(/<[^>]+>/g, ' ');

export async function POST(req: NextRequest) {
  if (!process.env.SPECBOOK_WEBHOOK_SECRET) return NextResponse.json({ error: 'webhook not configured' }, { status: 503 });
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const ev = await req.json().catch(() => null);
  const type: string = ev?.eventType ?? '';
  if (!['workitem.created', 'workitem.updated'].includes(type)) return NextResponse.json({ ignored: true });

  const res = ev.resource ?? {};
  // ב-updated השדות הנוכחיים נמצאים ב-revision; ב-created ישירות ב-fields
  const f: Record<string, any> = res.revision?.fields ?? res.fields ?? {};
  const val = (k: string) => { const v = f[k]; return v && typeof v === 'object' && 'newValue' in v ? v.newValue : v; };
  const id: number = res.workItemId ?? res.id ?? res.revision?.id;
  if (!id) return NextResponse.json({ ignored: true });

  const title = String(val('System.Title') ?? `משימה #${id}`);
  const state = String(val('System.State') ?? '');
  const wiType = String(val('System.WorkItemType') ?? '');
  const tags = String(val('System.Tags') ?? '');
  const text = `${title} ${tags} ${strip(String(val('System.Description') ?? ''))}`;
  const url = wiUrl(id);

  // זיהוי אפיונים קשורים: [[slug]] / spec:slug / /specbook/slug / תגית ששווה ל-slug
  const cand = new Set<string>();
  for (const m of text.matchAll(/\[\[([a-z0-9][a-z0-9-_]*)\]\]/gi)) cand.add(m[1].toLowerCase());
  for (const m of text.matchAll(/spec:([a-z0-9][a-z0-9-_]*)/gi)) cand.add(m[1].toLowerCase());
  for (const m of text.matchAll(/\/specbook\/([a-z0-9][a-z0-9-_]*)/gi)) cand.add(m[1].toLowerCase());
  for (const t of tags.split(';')) if (t.trim()) cand.add(t.trim().toLowerCase());

  const { Entity, Inbox } = models();
  const tracked = await Entity.find({ 'azureWorkItems.id': id });
  const linked = await Entity.find({ slug: { $in: [...cand] } });
  const ours = /specbook-origin/i.test(tags);

  // משימה שכבר מקושרת: רק מרעננים כותרת/סטטוס
  for (const e of tracked) {
    const w = e.azureWorkItems.find((x: any) => x.id === id);
    if (w) { w.title = title; if (state) w.state = state; await e.save(); }
  }

  const fresh = linked.filter(e => !tracked.some(t => t.slug === e.slug));
  for (const e of fresh) {
    e.azureWorkItems.push({ id, title, state, url });
    if (!ours) {
      e.needsSpecReview = true;
      e.reviewReason = `משימה #${id} — ${title}`;
    }
    await e.save();
  }

  if (linked.length || tracked.length) {
    await Inbox.deleteOne({ workItemId: id }); // קיבלה שיוך → יוצאת מהתור
  } else if (type === 'workitem.created') {
    await Inbox.updateOne({ workItemId: id }, { $set: { title, state, type: wiType, url } }, { upsert: true });
  }
  return NextResponse.json({ ok: true, linked: linked.map(e => e.slug) });
}
