// ייצוא כל האפיונים לתיקייה מקומית: specs/INDEX.md + specs/<type>/<slug>.md (עם Frontmatter) — לעבודה ישירה ב-Claude Code.
// שימוש:  SPECBOOK_URL=https://<app> SPECBOOK_AI_TOKEN=... node scripts/specbook-export.mjs [outDir]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = (process.env.SPECBOOK_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const headers = { Authorization: `Bearer ${process.env.SPECBOOK_AI_TOKEN ?? ''}` };
const out = process.argv[2] ?? 'specs';
const get = async (p) => { const r = await fetch(base + p, { headers }); if (!r.ok) throw new Error(`${p} → ${r.status}`); return r; };

const rows = await (await get('/api/ai/index?format=json')).json();
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'INDEX.md'), await (await get('/api/ai/index')).text());
for (const r of rows) {
  const md = (await (await get(`/api/ai/spec/${r.slug}`)).text());
  const fm = ['---', `slug: ${r.slug}`, `title: ${JSON.stringify(r.title)}`, `type: ${r.type}`, `track: ${JSON.stringify(r.track ?? '')}`, `extraTracks: ${JSON.stringify(r.extraTracks ?? [])}`,
    `status: ${r.status}`, `dependsOn: [${r.dependsOn.join(', ')}]`, `usedBy: [${r.usedBy.join(', ')}]`, '---', ''].join('\n');
  await mkdir(path.join(out, r.type), { recursive: true });
  await writeFile(path.join(out, r.type, `${r.slug}.md`), fm + md);
}
console.log(`יוצאו ${rows.length} אפיונים אל ${out}/`);
