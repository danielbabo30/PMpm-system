import { NextRequest, NextResponse } from 'next/server';
import { requireUserOrAiToken } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { usedByMap } from '@/lib/specbook/service';

// GET /api/ai/index — מפה תמציתית של כל הישויות, בלי תוכן המסמכים (ל-Claude, חוסך הקשר)
export async function GET(req: NextRequest) {
  if (!(await requireUserOrAiToken(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const list = await models().Entity.find({}, { versions: 0 }).sort({ type: 1, track: 1, slug: 1 }).lean<Record<string, any>[]>();
  const used = await usedByMap();
  const rows = list.map(e => ({ slug: e.slug, title: e.title, type: e.type, track: e.track ?? '', extraTracks: e.extraTracks ?? [], status: e.status, dependsOn: e.dependsOn, usedBy: used.get(e.slug) ?? [] }));
  if (req.nextUrl.searchParams.get('format') === 'json') return NextResponse.json(rows);
  const md = ['# אינדקס אפיונים', '', 'לקריאת אפיון: GET /api/ai/spec/<slug>?depth=1', '',
    '| slug | כותרת | סוג | אפיקים | סטטוס | קשור ל | בשימוש ע"י |', '|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.slug} | ${r.title} | ${r.type} | ${[r.track, ...r.extraTracks].filter(Boolean).join(', ')} | ${r.status} | ${r.dependsOn.join(', ')} | ${r.usedBy.join(', ')} |`)].join('\n');
  return new NextResponse(md, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
