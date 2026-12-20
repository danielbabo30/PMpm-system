import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { pickVersion } from '@/lib/specbook/service';

// הורדת ה-.docx המקורי (ללא שינוי) לעריכה ב-Word
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await requireUser(req))) return unauthorized();
  const { slug } = await params;
  const { Entity, File } = models();
  const e = await Entity.findOne({ slug }).lean<Record<string, any>>();
  const v = e && pickVersion(e, req.nextUrl.searchParams.get('v') ? Number(req.nextUrl.searchParams.get('v')) : undefined);
  const f = v && v.docxFileId && await File.findById(v.docxFileId).lean<Record<string, any>>();
  if (!f) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  const name = encodeURIComponent(v.originalName || `${slug}.docx`);
  return new NextResponse(f.data.buffer ? Buffer.from(f.data.buffer) : f.data, {
    headers: {
      'Content-Type': f.mime,
      'Content-Disposition': `attachment; filename*=UTF-8''${name}`,
    },
  });
}
