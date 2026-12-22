import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { migrateStatuses, summary, usedByMap } from '@/lib/specbook/service';

// רשימת ישויות (אינדקס/מקרא) עם חיפוש וסינון
export async function GET(req: NextRequest) {
  if (!(await requireUser(req))) return unauthorized();
  await migrateStatuses();
  const { Entity } = models();
  const sp = req.nextUrl.searchParams;
  const q = (sp.get('q') ?? '').trim();
  const filter: Record<string, unknown> = {};
  for (const k of ['type', 'status']) if (sp.get(k)) filter[k] = sp.get(k);
  if (sp.get('track')) filter.$and = [{ $or: [{ track: sp.get('track') }, { extraTracks: sp.get('track') }] }];
  if (sp.get('review') === '1') filter.needsSpecReview = true;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    // חיפוש בכותרת, slug ובתוכן ה-Markdown של הגרסה העדכנית
    filter.$or = [{ title: rx }, { slug: rx }, { 'versions.markdownContent': rx }];
  }
  const list = await Entity.find(filter, { versions: 0 }).sort({ track: 1, title: 1 }).lean<Record<string, any>[]>();
  const used = await usedByMap();
  const tracks = (await models().Track.find().sort({ name: 1 }).lean<{ name: string }[]>()).map(t => t.name);
  return NextResponse.json({
    items: list.map(e => summary(e, used.get(e.slug) ?? [])),
    tracks,
  });
}
