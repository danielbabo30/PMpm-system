import { models, ENTITY_TYPES, STATUSES, LEGACY_STATUS } from './db';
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

/** המרה חד-פעמית (לכל תהליך) של סטטוסים ישנים לחדשים */
let statusesMigrated = false;
export async function migrateStatuses() {
  if (statusesMigrated) return;
  const { Entity } = models();
  for (const [old, next] of Object.entries(LEGACY_STATUS)) await Entity.updateMany({ status: old }, { $set: { status: next } });
  statusesMigrated = true;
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
export const RESERVED_SLUGS = ['tracks', 'create', 'upload', 'inbox', 'refs', 'files', 'ai'];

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

/** מסמך חדש ריק (כתיבה באתר, בלי קובץ Word). הגרסה הראשונה נשארת "גרסה 1" — השמירה הראשונה מעדכנת אותה במקום. */
export async function createBlank(opts: { title: string; user: string }) {
  const { Entity } = models();
  const title = opts.title.trim();
  const entity = new Entity({ slug: await uniqueSlug(slugify(title)), title, owner: opts.user });
  const esc = title.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  entity.versions.push({
    versionNumber: 1, docxFileId: '', originalName: '', htmlContent: `<h1>${esc}</h1><p></p>`, markdownContent: '',
    changelogNote: 'מסמך חדש', kind: 'blank', sourceVersion: 1, uploadedBy: opts.user, createdAt: new Date(),
  });
  entity.currentVersion = 1;
  await entity.save();
  return entity.toObject() as Lean;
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
  // מסמך חדש שעוד לא נשמר: השמירה הראשונה מגדירה את גרסה 1 (ללא גרסה נוספת)
  if (cur.kind === 'blank') {
    cur.htmlContent = html; cur.markdownContent = markdown; cur.kind = 'upload'; cur.createdAt = new Date(); cur.uploadedBy = opts.user;
    cur.changelogNote = opts.note?.trim() || 'יצירה ראשונית';
    e.dependsOn = [...new Set([...(e.dependsOn ?? []), ...extractSlugs(markdown + ' ' + html)])].filter((x: string) => x !== e.slug);
    e.markModified('versions');
    await e.save();
    return 1;
  }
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
const HEAD_RE = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
const plain = (h: string) => h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** כותרות המסמך (לבחירת סעיפים להטמעה) */
export function outline(html: string): { text: string; level: number }[] {
  return [...html.matchAll(HEAD_RE)].map(m => ({ level: Number(m[1]), text: plain(m[2]) })).filter(h => h.text);
}

/** חילוץ סעיפים לפי כותרת: מהכותרת ועד הכותרת הבאה באותה רמה או גבוהה יותר (כולל תתי-סעיפים) */
export function extractSections(html: string, wanted: string[]): { html: string; missing: string[] } {
  const heads = [...html.matchAll(HEAD_RE)].map(m => ({ level: Number(m[1]), text: plain(m[2]), start: m.index! }));
  const ranges: [number, number][] = []; const missing: string[] = [];
  for (const w of wanted) {
    const i = heads.findIndex(h => h.text === w);
    if (i < 0) { missing.push(w); continue; }
    const next = heads.slice(i + 1).find(h => h.level <= heads[i].level);
    ranges.push([heads[i].start, next ? next.start : html.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) { const last = merged[merged.length - 1]; if (last && r[0] < last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r] as [number, number]); }
  return { html: merged.map(([a, b]) => html.slice(a, b)).join(''), missing };
}
const parseSections = (tag: string): string[] => {
  const m = /data-sections="([^"]*)"/i.exec(tag); if (!m) return [];
  try { const v = JSON.parse(decodeURIComponent(m[1])); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
};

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
        const wanted = parseSections(m[0]);
        const part = wanted.length ? extractSections(v.htmlContent, wanted) : null;
        const inner = await expandEmbeds(part ? part.html : v.htmlContent, [...visited, slug], depth + 1)
          + (part?.missing.length ? `<p class="spec-embed-warn">⚠ סעיפים שלא נמצאו באפיון המקור (ייתכן ששונה שמם): ${part.missing.map(x => x.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))).join(', ')}</p>` : '');
        const title = String(e.title).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
        box = `<section class="spec-embed" data-embed-slug="${slug}"><header class="spec-embed-head"><span>📎 מוטמע מתוך: <b>${title}</b> <i>(${wanted.length ? `${wanted.length === 1 ? 'סעיף' : 'סעיפים'} נבחרים` : 'תצוגה בלבד'})</i></span><a href="/specbook/${slug}?edit=1">עריכה באפיון המקורי ←</a></header><div class="spec-embed-body">${inner}</div></section>`;
      }
    }
    out = out.replace(m[0], () => box);
  }
  return out;
}
