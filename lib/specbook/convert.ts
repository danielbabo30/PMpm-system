// המרת .docx → HTML נאמן + Markdown נקי, וזיהוי קישורי [[slug]].
import mammoth from 'mammoth';
import TurndownService from 'turndown';
import { models } from './db';

const SLUG_RE = /\[\[([a-z0-9][a-z0-9-_]*)\]\]/gi;

export function extractSlugs(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(SLUG_RE)) out.add(m[1].toLowerCase());
  // הטמעות: <div data-spec-embed="slug">
  for (const m of text.matchAll(/data-spec-embed="([a-z0-9][a-z0-9-_]*)"/gi)) out.add(m[1].toLowerCase());
  // קישור פנימי רגיל (נוצר בעורך): <a href="/specbook/slug">
  // רק קישור אמיתי (href / Markdown), לא נתיבי תמונות כמו /api/specbook/files/<id>
  for (const m of text.matchAll(/(?:href="|\]\()\/specbook\/([a-z0-9][a-z0-9-_]*)/gi)) out.add(m[1].toLowerCase());
  return [...out];
}

/** הסרת קוד מסוכן מה-HTML (סקריפטים, מאפייני on*, קישורי javascript:) */
export function sanitize(html: string): string {
  return html
    .replace(/<\s*(script|style|iframe|object|embed)[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

/** HTML → Markdown רזה (גם למסמכים שנערכו באתר) */
export function htmlToMarkdown(html: string): string {
  const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced' });
  // טבלאות → טבלאות Markdown (GFM)
  td.addRule('table', {
    filter: 'table',
    replacement: (_c, node) => {
      const rows = Array.from((node as HTMLElement).querySelectorAll('tr')).map(tr =>
        Array.from(tr.querySelectorAll('th,td')).map(c => (c.textContent ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()));
      if (!rows.length) return '';
      const w = Math.max(...rows.map(r => r.length));
      const pad = (r: string[]) => `| ${[...r, ...Array(w - r.length).fill('')].join(' | ')} |`;
      return `\n\n${[pad(rows[0]), pad(Array(w).fill('---')), ...rows.slice(1).map(pad)].join('\n')}\n\n`;
    },
  });
  // אפיון מוטמע — ב-Markdown נשאר רק ציון המקור (התוכן שלו נקרא מהאפיון המקורי)
  td.addRule('embed', { filter: n => n.nodeName === 'DIV' && !!(n as HTMLElement).getAttribute('data-spec-embed'), replacement: (_c, n) => {
    const el = n as HTMLElement; let secs = '';
    try { const a = JSON.parse(decodeURIComponent(el.getAttribute('data-sections') || '[]')); if (a.length) secs = ` (סעיפים: ${a.join(', ')})`; } catch { /* ignore */ }
    return `\n\nתוכן מוטמע מ-[[${el.getAttribute('data-spec-embed')}]]${secs}\n\n`;
  } });
  // תמונות — רק טקסט חלופי, כדי לא לנפח את ההקשר של ה-AI
  td.addRule('img', { filter: 'img', replacement: (_c, n) => `![${(n as HTMLElement).getAttribute('alt') || 'תמונה'}]()` });
  return td.turndown(html).replace(/\\\[\\\[([a-z0-9_-]+)\\\]\\\]/gi, '[[$1]]') // turndown מבריח סוגריים; מחזירים כדי ש-[[slug]] יישאר קריא ל-AI
    .replace(/\n{3,}/g, '\n\n').trim();
}

export async function convertDocx(buffer: Buffer): Promise<{ html: string; markdown: string; title: string }> {
  const { File } = models();
  const result = await mammoth.convertToHtml({ buffer }, {
    // תמונות נשמרות כקבצים ב-DB ומוגשות מ-/api/specbook/files/:id (ולא כ-base64 בתוך ה-HTML)
    convertImage: mammoth.images.imgElement(async image => {
      const data = await image.read();
      const f = await File.create({ mime: image.contentType, size: data.length, data });
      return { src: `/api/specbook/files/${f._id}` };
    }),
    styleMap: ['p[style-name="Title"] => h1.doc-title:fresh', 'p[style-name="כותרת"] => h1.doc-title:fresh'],
  });
  const html = sanitize(result.value);

  const markdown = htmlToMarkdown(html);

  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const title = (h1 ? h1[1].replace(/<[^>]+>/g, '') : '').trim();
  return { html, markdown, title };
}

/** בזמן הצגה: [[slug]] → קישור לחיץ. known = סלאגים קיימים; האחרים מסומנים כשבורים. */
export function renderRefs(html: string, known: Set<string>): string {
  // קישורים פנימיים שנוצרו בעורך → אותו מראה/תצוגה מקדימה כמו [[slug]]; קישורים חיצוניים נפתחים בלשונית חדשה
  html = html.replace(/<a\b([^>]*?)href="(\/specbook\/([a-z0-9][a-z0-9-_]*))"([^>]*)>/gi, (_m, pre: string, href: string, slug: string, post: string) =>
    known.has(slug.toLowerCase())
      ? `<a href="${href}" class="spec-ref spec-ref-text" data-slug="${slug.toLowerCase()}">`
      : `<a${pre ? ' ' + pre.trim() : ''} href="#" class="spec-ref-broken" title="האפיון לא קיים">`)
    .replace(/<a\b(?![^>]*\bclass="spec-ref)([^>]*?)href="(https?:|mailto:)([^"]*)"([^>]*)>/gi,
      (_m, pre: string, proto: string, rest: string) => `<a ${pre.replace(/\b(target|rel)="[^"]*"/g, '').trim()} href="${proto}${rest}" target="_blank" rel="noopener noreferrer nofollow">`);
  return html.replace(SLUG_RE, (_m, s: string) => {
    const slug = s.toLowerCase();
    return known.has(slug)
      ? `<a href="/specbook/${slug}" class="spec-ref" data-slug="${slug}">${slug}</a>`
      : `<span class="spec-ref-broken" title="הישות לא קיימת עדיין">${slug}</span>`;
  });
}

export function slugify(s: string): string {
  const base = s.toLowerCase().replace(/\.docx$/i, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return base || 'spec';
}
