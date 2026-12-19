import { models, ENTITY_TYPES, STATUSES } from './db';
import { describeChanges } from './diff';
import { convertDocx, extractSlugs, htmlToMarkdown, sanitize, slugify } from './convert';

type Lean = Record<string, any>;

/** גרסה אחרונה של ישות (או גרסה מסוימת) */
function autoDiff(entity: Lean, newMd: string) {
  const prev = (entity.versions as Lean[]).find(v => v.versionNumber === entity.currentVersion);
  return describeChanges(prev?.markdownContent ?? '', newMd);
}
const joinNote = (auto: string, extra?: string) => [auto, extra?.trim() && `הערה: ${extra.trim()}`].filter(Boolean).join('\n');

export function pickVersion(e: Lean, v?: number) {
  const n = v ?? e.currentVersion;
  return (e.versions as Lean[]).find(x => x.versionNumber === n) ?? null;
}

/** מטא-דאטה בלבד (ללא תוכן המסמכים) — לרשימות */
export function summary(e: Lean, usedBy: string[] = []) {
  return {
    slug: e.slug, title: e.title, type: e.type, track: e.track ?? '', extraTracks: e.extraTracks ?? [], status: e.status, owner: e.owner,
    dependsOn: e.dependsOn, usedBy, needsSpecReview: e.needsSpecReview,
    reviewReason: e.reviewReason, azureWorkItems: e.azureWorkItems, currentVersion: e.currentVersion,
    updatedAt: e.updatedAt,
  };
}

/** Backlinks: כל הישויות שמקשרות אל slug (חישוב דינמי) */
export async function usedByMap(): Promise<Map<string, string[]>> {
  const { Entity } = models();
  const all = await Entity.find({}, { slug: 1, dependsOn: 1 }).lean<Lean[]>();
  const map = new Map<string, string[]>();
  for (const e of all) for (const d of e.dependsOn ?? []) {
    if (!map.has(d)) map.set(d, []);
    map.get(d)!.push(e.slug);
  }
  return map;
}

// שמות שמורים — מתנגשים עם נתיבי ה-API (/api/specbook/tracks וכו')
export const RESERVED_SLUGS = ['tracks', 'upload', 'inbox', 'refs', 'files', 'ai'];

export async function uniqueSlug(base: string): Promise<string> {
  const { Entity } = models();
  let s = base, i = 2;
  while (RESERVED_SLUGS.includes(s) || await Entity.exists({ slug: s })) s = `${base}-${i++}`;
  return s;
}

/**
 * העלאת קובץ Word: יוצר ישות חדשה (טיוטה) או גרסה חדשה לישות קיימת.
 * הקובץ המקורי נשמר כמו שהוא; HTML ו-Markdown נוצרים אוטומטית.
 */
export async function ingestDocx(opts: { buffer: Buffer; filename: string; user: string; slug?: string; note?: string }) {
  const { Entity, File } = models();
  const { html, markdown, title } = await convertDocx(opts.buffer);
  const docx = await File.create({
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    name: opts.filename, size: opts.buffer.length, data: opts.buffer,
  });
  const refs = extractSlugs(markdown + ' ' + html);

  let entity = opts.slug ? await Entity.findOne({ slug: opts.slug }) : null;
  if (opts.slug && !entity) throw new Error('הישות לא נמצאה');
  if (!entity) {
    entity = new Entity({
      slug: await uniqueSlug(slugify(opts.filename)),
      title: title || opts.filename.replace(/\.docx$/i, ''),
      owner: opts.user,
    });
  }
  const versionNumber = (entity.currentVersion ?? 0) + 1;
  const diff = versionNumber === 1 ? null : autoDiff(entity, markdown);
  entity.versions.push({
    versionNumber, docxFileId: String(docx._id), originalName: opts.filename,
    htmlContent: html, markdownContent: markdown,
    // העלאה ראשונה היא תמיד גרסה 1; בעדכונים התיאור נוצר אוטומטית מההשוואה לגרסה הקודמת (+ הערה אופציונלית)
    changelogNote: versionNumber === 1 ? (opts.note || 'העלאה ראשונית') : joinNote(diff?.summary || 'לא זוהו שינויי תוכן', opts.note),
    extraNote: opts.note?.trim() ?? '', changeHeadline: diff?.headline ?? '', changedSections: diff ? diff.sections : undefined,
    kind: 'upload', sourceVersion: versionNumber, uploadedBy: opts.user, createdAt: new Date(),
  });
  entity.currentVersion = versionNumber;
  // dependsOn מתעדכן אוטומטית מקישורי [[slug]] (איחוד עם קישורים ידניים קיימים)
  entity.dependsOn = [...new Set([...(entity.dependsOn ?? []), ...refs])].filter((s: string) => s !== entity!.slug);
  await entity.save();
  return { entity: entity.toObject() as Lean, autoLinks: refs };
}

/** ולידציה ונירמול של שדות מטא-דאטה מה-UI */
export function cleanMeta(b: Lean) {
  const out: Lean = {};
  if (typeof b.title === 'string' && b.title.trim()) out.title = b.title.trim();
  if (ENTITY_TYPES.includes(b.type)) out.type = b.type;
  if (STATUSES.includes(b.status)) out.status = b.status;
  if (typeof b.track === 'string') out.track = b.track.trim();
  if (Array.isArray(b.extraTracks)) out.extraTracks = [...new Set(b.extraTracks.map((t: string) => String(t).trim()).filter(Boolean))];
  if (typeof b.owner === 'string') out.owner = b.owner.trim();
  if (Array.isArray(b.dependsOn)) out.dependsOn = [...new Set(b.dependsOn.map((t: string) => String(t).trim().toLowerCase()).filter(Boolean))];
  return out;
}

/** עריכת תוכן באתר: יוצרת גרסה חדשה; תיאור השינוי מזוהה אוטומטית ותאריך נרשם */
export async function saveEdit(opts: { slug: string; html: string; note?: string; user: string }) {
  const { Entity } = models();
  const e = await Entity.findOne({ slug: opts.slug });
  if (!e) throw new Error('הישות לא נמצאה');
  const cur = (e.versions as Lean[]).find(v => v.versionNumber === e.currentVersion);
  if (!cur) throw new Error('אין גרסה לעריכה');
  const html = sanitize(opts.html);
  const markdown = htmlToMarkdown(html);
  const diff = describeChanges(cur.markdownContent ?? '', markdown);
  if (!diff.summary) throw new Error('NO_CHANGES');
  const versionNumber = e.currentVersion + 1;
  e.versions.push({
    versionNumber, docxFileId: cur.docxFileId, originalName: cur.originalName,
    htmlContent: html, markdownContent: markdown, changelogNote: joinNote(diff.summary, opts.note), extraNote: opts.note?.trim() ?? '', changeHeadline: diff.headline, changedSections: diff.sections, kind: 'edit',
    sourceVersion: cur.sourceVersion ?? cur.versionNumber, uploadedBy: opts.user, createdAt: new Date(),
  });
  e.currentVersion = versionNumber;
  const refs = extractSlugs(markdown + ' ' + html);
  e.dependsOn = [...new Set([...(e.dependsOn ?? []), ...refs])].filter((s: string) => s !== e.slug);
  await e.save();
  return versionNumber;
}

/** טבלת שינויים: שורה לכל גרסה + אירועי "סומן כעדכני", מהחדש לישן */
export function changeTable(e: Lean) {
  const rows = (e.versions as Lean[]).map(v => ({
    kind: v.kind === 'edit' ? 'edit' : v.versionNumber === 1 ? 'first' : 'upload',
    version: v.versionNumber as number | null, date: v.createdAt, note: v.changelogNote, by: v.uploadedBy,
    // מידע מובנה: הסעיפים ששונו (null בגרסאות ישנות) + הערה ידנית
    sections: (v.changedSections ?? null) as string[] | null, headline: v.changeHeadline ?? '', extra: v.extraNote ?? '',
  }));
  for (const r of e.reviewEvents ?? []) rows.push({ kind: 'review', version: null, date: r.at, note: r.note, by: r.by, sections: null, headline: '', extra: '' });
  return rows.sort((a, b) => +new Date(b.date) - +new Date(a.date));
}

const EMBED_RE = /<div\b[^>]*data-spec-embed="([a-z0-9][a-z0-9-_]*)"[^>]*>[\s\S]*?<\/div>/gi;

/**
 * הטמעת אפיונים: כל <div data-spec-embed="slug"> מוחלף בתוכן הנוכחי של האפיון המקורי (תצוגה בלבד).
 * התוכן נקרא בכל הצגה, ולכן כל שינוי במקור מופיע מיד גם באפיון המטמיע. הגנה מפני הטמעה מעגלית ועומק > 3.
 */
export async function expandEmbeds(html: string, visited: string[], depth = 0): Promise<string> {
  const { Entity } = models();
  const matches = [...html.matchAll(EMBED_RE)];
  if (!matches.length) return html;
  let out = html;
  for (const m of matches) {
    const slug = m[1].toLowerCase();
    let box: string;
    if (visited.includes(slug) || depth >= 3) {
      box = `<section class="spec-embed spec-embed-missing">הטמעה מעגלית או עמוקה מדי: ${slug}</section>`;
    } else {
      const e = await Entity.findOne({ slug }).lean<Lean>();
      const v = e && pickVersion(e);
      if (!e || !v) box = `<section class="spec-embed spec-embed-missing">האפיון המוטמע לא נמצא: ${slug}</section>`;
      else {
        const inner = await expandEmbeds(v.htmlContent, [...visited, slug], depth + 1);
        const title = String(e.title).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
        box = `<section class="spec-embed" data-embed-slug="${slug}"><header class="spec-embed-head"><span>📎 מוטמע מתוך: <b>${title}</b> <i>(תצוגה בלבד)</i></span><a href="/specbook/${slug}?edit=1">עריכה באפיון המקורי ←</a></header><div class="spec-embed-body">${inner}</div></section>`;
      }
    }
    out = out.replace(m[0], () => box);
  }
  return out;
}
