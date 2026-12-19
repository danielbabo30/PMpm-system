import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { saveEdit } from '@/lib/specbook/service';

// שמירת עריכת תוכן באתר → גרסה חדשה. תיאור השינוי והתאריך נרשמים אוטומטית (הערה ידנית אופציונלית).
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug } = await params;
  const { html, note } = await req.json().catch(() => ({}));
  if (typeof html !== 'string' || !html.trim()) return NextResponse.json({ error: 'התוכן ריק' }, { status: 400 });
  if (html.length > 3_000_000) return NextResponse.json({ error: 'התוכן גדול מדי' }, { status: 413 });
  try {
    const v = await saveEdit({ slug, html, note: String(note ?? ''), user: user.name });
    return NextResponse.json({ currentVersion: v });
  } catch (e) {
    const m = (e as Error).message;
    if (m === 'NO_CHANGES') return NextResponse.json({ error: 'לא זוהו שינויים בתוכן — אין מה לשמור' }, { status: 409 });
    return NextResponse.json({ error: m }, { status: 404 });
  }
}
