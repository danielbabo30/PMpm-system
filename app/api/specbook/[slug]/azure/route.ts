import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { AZ, appBase, wiUrl } from '@/lib/specbook/azure';

type Ctx = { params: Promise<{ slug: string }> };

// סוגי המשימות האפשריים + האם ה-PAT מוגדר; עם ?refresh=1 מרענן סטטוסים מ-Azure
export async function GET(req: NextRequest, { params }: Ctx) {
  if (!(await requireUser(req))) return unauthorized();
  const { slug } = await params;
  const { Entity } = models();
  const e = await Entity.findOne({ slug });
  if (!e) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });

  if (req.nextUrl.searchParams.get('refresh') === '1' && AZ.pat() && e.azureWorkItems.length) {
    try {
      const ids = e.azureWorkItems.map((w: any) => w.id).join(',');
      const r = await fetch(`${AZ.org()}/${encodeURIComponent(AZ.project())}/_apis/wit/workitems?ids=${ids}&fields=System.Title,System.State&api-version=7.1`, { headers: { Authorization: AZ.auth() } });
      if (r.ok) {
        const data = await r.json();
        for (const w of e.azureWorkItems) {
          const f = data.value?.find((x: any) => x.id === w.id)?.fields;
          if (f) { w.state = f['System.State']; w.title = f['System.Title']; }
        }
        await e.save();
      }
    } catch { /* נשאר עם הסטטוס השמור */ }
  }
  return NextResponse.json({ configured: !!AZ.pat(), types: AZ.types(), items: e.azureWorkItems });
}

// יצירת משימה ב-Azure DevOps מתוך האפיון
export async function POST(req: NextRequest, { params }: Ctx) {
  if (!(await requireUser(req))) return unauthorized();
  if (!AZ.pat()) return NextResponse.json({ error: 'חסר AZURE_DEVOPS_PAT ב-.env.local' }, { status: 500 });
  const { slug } = await params;
  const { Entity } = models();
  const e = await Entity.findOne({ slug });
  if (!e) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });

  const { title, type, description } = await req.json().catch(() => ({}));
  if (!title?.trim()) return NextResponse.json({ error: 'חסרה כותרת' }, { status: 400 });
  if (!AZ.types().includes(type)) return NextResponse.json({ error: 'סוג משימה לא חוקי' }, { status: 400 });

  const link = `${appBase(req.nextUrl.origin)}/specbook/${slug}`;
  const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
  const body = `${description ? `<p>${esc(description).replace(/\n/g, '<br>')}</p>` : ''}<p>אפיון: <a href="${link}">${esc(e.title)}</a> (${slug})</p>`;
  const patch = [
    { op: 'add', path: '/fields/System.Title', value: String(title).slice(0, 255) },
    { op: 'add', path: '/fields/System.Description', value: body },
    // תגית שמאפשרת ל-Webhook לשייך את המשימה לאפיון; specbook-origin מונע דגל "דורש בדיקה" על משימה שנוצרה מכאן
    { op: 'add', path: '/fields/System.Tags', value: `spec:${slug}; specbook-origin` },
    { op: 'add', path: '/relations/-', value: { rel: 'Hyperlink', url: link, attributes: { comment: 'אפיון במערכת' } } },
  ];
  const r = await fetch(`${AZ.org()}/${encodeURIComponent(AZ.project())}/_apis/wit/workitems/$${encodeURIComponent(type)}?api-version=7.1`, {
    method: 'POST', headers: { Authorization: AZ.auth(), 'Content-Type': 'application/json-patch+json' }, body: JSON.stringify(patch),
  }).catch(() => null);
  if (!r) return NextResponse.json({ error: 'לא ניתן להתחבר ל-Azure DevOps' }, { status: 502 });
  if (!r.ok) return NextResponse.json({ error: `Azure DevOps החזיר שגיאה (${r.status})` }, { status: 502 });
  const wi = await r.json();
  const item = { id: wi.id, title: wi.fields['System.Title'], state: wi.fields['System.State'], url: wiUrl(wi.id) };
  if (!e.azureWorkItems.some((w: any) => w.id === wi.id)) e.azureWorkItems.push(item);
  await e.save();
  return NextResponse.json(item);
}
