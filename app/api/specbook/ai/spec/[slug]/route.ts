import { NextRequest, NextResponse } from 'next/server';
import { requireUserOrAiToken } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { pickVersion, usedByMap } from '@/lib/specbook/service';

// GET /api/ai/spec/:slug?depth=1 — ה-Markdown של הישות + מטא-דאטה; ב-depth=1 גם תקציר הישויות המקושרות ישירות
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await requireUserOrAiToken(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { slug } = await params;
  const { Entity } = models();
  const e = await Entity.findOne({ slug }).lean<Record<string, any>>();
  if (!e) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const used = (await usedByMap()).get(slug) ?? [];
  const depth = Math.min(Number(req.nextUrl.searchParams.get('depth') ?? 0) || 0, 1);

  const meta = (x: Record<string, any>) =>
    `- type: ${x.type} | tracks: ${[x.track, ...(x.extraTracks ?? [])].filter(Boolean).join(', ') || '-'} | status: ${x.status} | version: ${x.currentVersion}${x.needsSpecReview ? ' | ⚠ needs spec review' : ''}`;
  let md = `# ${e.title} (${e.slug})\n${meta(e)}\n- dependsOn: ${e.dependsOn.join(', ') || '-'}\n- usedBy: ${used.join(', ') || '-'}\n\n${pickVersion(e)?.markdownContent ?? ''}\n`;

  const openQ = (e.questions ?? []).filter((q: any) => !q.done);
  if (openQ.length) md += `\n---\n## שאלות פתוחות על האפיון\n\n${openQ.map((q: any) => `- ${q.text}${q.quote ? ` (בהקשר: "${String(q.quote).slice(0, 80)}")` : ''}`).join('\n')}\n`;

  if (depth >= 1) {
    const rel = await Entity.find({ slug: { $in: [...e.dependsOn, ...used] } }).lean<Record<string, any>[]>();
    const brief = (x: Record<string, any>) => {
      const t = (pickVersion(x)?.markdownContent ?? '').replace(/\s+/g, ' ').trim();
      return `### ${x.title} (${x.slug})\n${meta(x)}\n${t.slice(0, 600)}${t.length > 600 ? '…' : ''}\n`;
    };
    const dep = rel.filter(x => e.dependsOn.includes(x.slug)), by = rel.filter(x => used.includes(x.slug));
    if (dep.length) md += `\n---\n## ישויות שהאפיון קשור אליהן (תקציר)\n\n${dep.map(brief).join('\n')}`;
    if (by.length) md += `\n---\n## ישויות שמשתמשות באפיון הזה (תקציר)\n\n${by.map(brief).join('\n')}`;
  }
  if (req.nextUrl.searchParams.get('format') === 'json') return NextResponse.json({ slug, markdown: md });
  return new NextResponse(md, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
