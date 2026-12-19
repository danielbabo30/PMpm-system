import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';

// רשימת האפיקים (עם מספר ישויות בכל אפיק). אפיקים שכבר הוזנו בישויות ועדיין לא ברשימה מתווספים אוטומטית.
export async function GET(req: NextRequest) {
  if (!(await requireUser(req))) return unauthorized();
  const { Track, Entity } = models();
  for (const name of [...(await Entity.distinct('track')), ...(await Entity.distinct('extraTracks'))].filter(Boolean)) {
    await Track.updateOne({ name }, { $setOnInsert: { name } }, { upsert: true });
  }
  const tracks = await Track.find().sort({ name: 1 }).lean<{ _id: unknown; name: string }[]>();
  // ספירה לפי כל האפיקים של כל ישות (ראשי + נוספים)
  const counts = await Entity.aggregate([{ $project: { t: { $setUnion: [[{ $ifNull: ['$track', ''] }], { $ifNull: ['$extraTracks', []] }] } } }, { $unwind: '$t' }, { $match: { t: { $ne: '' } } }, { $group: { _id: '$t', n: { $sum: 1 } } }]);
  const n = new Map(counts.map((c: { _id: string; n: number }) => [c._id, c.n]));
  return NextResponse.json({ items: tracks.map(t => ({ id: String(t._id), name: t.name, count: n.get(t.name) ?? 0 })) });
}

// הקמת אפיק חדש
export async function POST(req: NextRequest) {
  if (!(await requireUser(req))) return unauthorized();
  const { name } = await req.json().catch(() => ({}));
  const clean = String(name ?? '').trim();
  if (!clean) return NextResponse.json({ error: 'יש להזין שם אפיק' }, { status: 400 });
  const { Track } = models();
  if (await Track.exists({ name: clean })) return NextResponse.json({ error: 'אפיק בשם הזה כבר קיים' }, { status: 409 });
  const t = await Track.create({ name: clean });
  return NextResponse.json({ id: String(t._id), name: t.name, count: 0 });
}
