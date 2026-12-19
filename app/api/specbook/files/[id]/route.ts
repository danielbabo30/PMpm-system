import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';

// תמונות שחולצו מקובצי Word. מוגשות רק כתמונות (לא ניתן להגיש כך את ה-docx).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireUser(req))) return unauthorized();
  const { id } = await params;
  const { File } = models();
  const f = await File.findById(id).lean<Record<string, any>>().catch(() => null);
  if (!f || !String(f.mime).startsWith('image/') || f.mime.includes('svg')) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(Buffer.from(f.data.buffer ?? f.data), {
    headers: { 'Content-Type': f.mime, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' },
  });
}
