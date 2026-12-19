// זיהוי אוטומטי של שינויים בין שתי גרסאות (על בסיס ה-Markdown) → תיאור בעברית לטבלת השינויים.

interface Block { text: string; heading: string }

/** פיצול למקטעים (פסקה/שורת טבלה/פריט רשימה) תוך שמירת הכותרת שמתחתיה הם נמצאים */
function blocks(md: string): Block[] {
  const out: Block[] = []; let heading = '';
  for (const raw of md.split('\n')) {
    const t = raw.trim();
    if (!t || /^\|\s*(---\s*\|\s*)+$/.test(t)) continue; // שורות ריקות / מפריד כותרת בטבלה
    const h = /^#{1,6}\s+(.*)$/.exec(t);
    if (h) heading = h[1].trim();
    out.push({ text: t, heading });
  }
  return out;
}

type Op = { t: 'same' | 'del' | 'add'; b: Block };

function lcsDiff(a: Block[], b: Block[]): Op[] {
  const n = a.length, m = b.length;
  // מסמכים גדולים מאוד: השוואה לפי קבוצות כדי לא לחרוג בזמן/זיכרון
  if (n * m > 6_000_000) {
    const sa = new Set(a.map(x => x.text)), sb = new Set(b.map(x => x.text));
    return [...a.filter(x => !sb.has(x.text)).map(x => ({ t: 'del' as const, b: x })), ...b.filter(x => !sa.has(x.text)).map(x => ({ t: 'add' as const, b: x }))];
  }
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[i].text === b[j].text ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops: Op[] = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i].text === b[j].text) { ops.push({ t: 'same', b: b[j] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push({ t: 'del', b: a[i++] });
    else ops.push({ t: 'add', b: b[j++] });
  }
  while (i < n) ops.push({ t: 'del', b: a[i++] });
  while (j < m) ops.push({ t: 'add', b: b[j++] });
  return ops;
}

const clean = (s: string) => s.replace(/^[#>\-*\d.\s|]+/, '').replace(/[*_`|\\]/g, ' ').replace(/\s+/g, ' ').trim();
const cut = (s: string, n = 60) => { const c = clean(s); return c.length > n ? c.slice(0, n) + '…' : c; };

export interface DiffResult { changed: number; added: number; removed: number; summary: string; headline: string; sections: string[] }

export function describeChanges(oldMd: string, newMd: string): DiffResult {
  const ops = lcsDiff(blocks(oldMd), blocks(newMd));
  const items: string[] = []; let changed = 0, added = 0, removed = 0;
  const sections: string[] = []; // הסעיפים (כותרות) שבהם זוהה שינוי, לפי סדר המסמך; '' = לפני הכותרת הראשונה
  const mark = (h: string) => { const x = clean(h); if (!sections.includes(x)) sections.push(x); };
  const where = (h: string) => (h ? ` בסעיף "${cut(h, 40)}"` : '');

  for (let k = 0; k < ops.length;) {
    if (ops[k].t === 'same') { k++; continue; }
    const dels: Block[] = [], adds: Block[] = [];
    while (k < ops.length && ops[k].t !== 'same') { (ops[k].t === 'del' ? dels : adds).push(ops[k].b); k++; }
    const pairs = Math.min(dels.length, adds.length);
    for (let p = 0; p < pairs; p++) { changed++; mark(adds[p].heading); items.push(`שונה${where(adds[p].heading)}: "${cut(dels[p].text)}" ← "${cut(adds[p].text)}"`); }
    for (const d of dels.slice(pairs)) { removed++; mark(d.heading); items.push(`הוסר${where(d.heading)}: "${cut(d.text)}"`); }
    for (const a of adds.slice(pairs)) { added++; mark(a.heading); items.push(`נוסף${where(a.heading)}: "${cut(a.text)}"`); }
  }
  if (!items.length) return { changed, added, removed, summary: '', headline: '', sections: [] };

  const parts = [changed && `שונו ${changed}`, added && `נוספו ${added}`, removed && `הוסרו ${removed}`].filter(Boolean).join(', ');
  const MAX = 8;
  const shown = items.slice(0, MAX).map(x => `• ${x}`);
  if (items.length > MAX) shown.push(`• ועוד ${items.length - MAX} שינויים`);
  return { changed, added, removed, sections, headline: parts, summary: `${parts} (מקטעי טקסט/שורות טבלה)\n${shown.join('\n')}` };
}
