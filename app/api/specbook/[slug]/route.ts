import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { renderRefs } from '@/lib/specbook/convert';
import { migrateStatuses, RESERVED_SLUGS, changeTable, cleanMeta, expandEmbeds, pickVersion, summary, usedByMap } from '@/lib/specbook/service';

type Ctx = { params: Promise<{ slug: string }> };

// עמוד ישות: מטא-דאטה, HTML (עם [[slug]] מומר לקישורים), היסטוריית גרסאות, Backlinks
export async function GET(req: NextRequest, { params }: Ctx) {
  if (!(await requireUser(req))) return unauthorized();
  const { slug } = await params;
  await migrateStatuses();
  const { Entity } = models();
  const e = await Entity.findOne({ slug }).lean<Record<string, any>>();
  if (!e) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });

  const vParam = req.nextUrl.searchParams.get('v');
  const ver = pickVersion(e, vParam ? Number(vParam) : undefined);
  const known = new Set((await Entity.find({}, { slug: 1 }).lean<{ slug: string }[]>()).map(x => x.slug));
  const used = (await usedByMap()).get(slug) ?? [];
  const titles = await Entity.find({ slug: { $in: [...used, ...e.dependsOn] } }, { slug: 1, title: 1, type: 1 }).lean<Record<string, any>[]>();

  return NextResponse.json({
    ...summary(e, used),
    lastReviewedBy: e.lastReviewedBy, lastReviewedAt: e.lastReviewedAt,
    html: ver ? renderRefs(await expandEmbeds(ver.htmlContent, [slug]), known) : '',
    viewingVersion: ver?.versionNumber ?? null,
    questions: (e.questions ?? []).map((q: any) => ({ _id: String(q._id), text: q.text, mentions: q.mentions ?? [], replies: (q.replies ?? []).map((r: any) => ({ _id: String(r._id), text: r.text, mentions: r.mentions ?? [], createdBy: r.createdBy, createdAt: r.createdAt })), quote: q.quote, createdBy: q.createdBy, createdAt: q.createdAt, done: !!q.done, doneBy: q.doneBy, doneAt: q.doneAt })),
    changes: changeTable(e),
    sourceVersion: ver?.sourceVersion ?? ver?.versionNumber ?? null,
    rawHtml: req.nextUrl.searchParams.get('raw') === '1' ? ver?.htmlContent ?? '' : undefined,
    related: Object.fromEntries(titles.map(t => [t.slug, { title: t.title, type: t.type }])),
  });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  if (!(await requireUser(req))) return unauthorized();
  const { slug } = await params;
  const { Entity } = models();
  const body = await req.json().catch(() => ({}));
  const upd = cleanMeta(body);
  // האפיק חייב להיות מהרשימה המנוהלת
  // כל האפיקים (ראשי + נוספים) חייבים להיות מהרשימה המנוהלת
  if (upd.track) upd.extraTracks = (upd.extraTracks ?? undefined) && upd.extraTracks.filter((t: string) => t !== upd.track);
  const wanted = [...(upd.track ? [upd.track] : []), ...(upd.extraTracks ?? [])];
  if (wanted.length) {
    const found = await models().Track.countDocuments({ name: { $in: wanted } });
    if (found !== new Set(wanted).size) return NextResponse.json({ error: 'אחד האפיקים לא קיים ברשימה' }, { status: 400 });
  }
  // כל פיצ'ר חייב להיות משויך לאפיק
  const curE = await Entity.findOne({ slug }, { type: 1, track: 1 }).lean<Record<string, any>>();
  if (!curE) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  if (upd.extraTracks && !upd.track) upd.extraTracks = upd.extraTracks.filter((t: string) => t !== curE.track);
  if ((upd.type ?? curE.type) === 'feature' && !(upd.track ?? curE.track)) {
    return NextResponse.json({ error: 'פיצ\'ר חייב להיות משויך לאפיק' }, { status: 400 });
  }
  // שינוי slug (רק פורמט תקין ויחיד) — מעדכן גם הפניות בישויות אחרות
  const newSlug = typeof body.newSlug === 'string' ? body.newSlug.trim().toLowerCase() : '';
  if (newSlug && newSlug !== slug) {
    if (RESERVED_SLUGS.includes(newSlug) || !/^[a-z0-9][a-z0-9-_]*$/.test(newSlug)) return NextResponse.json({ error: 'slug חייב להיות באנגלית קטנה, ספרות ומקפים' }, { status: 400 });
    if (await Entity.exists({ slug: newSlug })) return NextResponse.json({ error: 'ה-slug כבר קיים' }, { status: 409 });
    upd.slug = newSlug;
    await Entity.updateMany({ dependsOn: slug }, { $set: { 'dependsOn.$[x]': newSlug } }, { arrayFilters: [{ x: slug }] });
  }
  if (upd.dependsOn) upd.dependsOn = upd.dependsOn.filter((s: string) => s !== (upd.slug ?? slug));
  const e = await Entity.findOneAndUpdate({ slug }, { $set: upd }, { new: true }).lean<Record<string, any>>();
  if (!e) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  return NextResponse.json({ slug: e.slug });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  if (user.is_admin !== 1) return NextResponse.json({ error: 'מחיקה למנהלים בלבד' }, { status: 403 });
  const { slug } = await params;
  const { Entity } = models();
  await Entity.deleteOne({ slug });
  await Entity.updateMany({ dependsOn: slug }, { $pull: { dependsOn: slug } });
  return NextResponse.json({ ok: true });
}
