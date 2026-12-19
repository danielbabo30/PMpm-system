import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { ingestDocx } from '@/lib/specbook/service';

export const runtime = 'nodejs';

// העלאת גרסה חדשה לישות קיימת
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { slug } = await params;
  const form = await req.formData();
  const file = form.get('file') as File | null;
  if (!file || !/\.docx$/i.test(file.name)) return NextResponse.json({ error: 'יש להעלות קובץ .docx' }, { status: 400 });
  const note = String(form.get('note') ?? '').trim();
  if (file.size > 4 * 1024 * 1024) return NextResponse.json({ error: 'הקובץ גדול מ-4MB' }, { status: 413 });
  try {
    const { entity } = await ingestDocx({
      buffer: Buffer.from(await file.arrayBuffer()), filename: file.name, user: user.name, slug,
      note,
    });
    return NextResponse.json({ currentVersion: entity.currentVersion });
  } catch (e) {
    console.error('specbook version', e);
    return NextResponse.json({ error: 'לא ניתן לקרוא את הקובץ' }, { status: 422 });
  }
}
