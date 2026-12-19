import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { ingestDocx } from '@/lib/specbook/service';

export const runtime = 'nodejs';
const MAX = 4 * 1024 * 1024; // מגבלת גוף בקשה ב-Vercel ~4.5MB

// העלאת .docx חדש → ישות חדשה (טיוטה); המשתמש משלים שיוך במגירה
export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const form = await req.formData();
  const file = form.get('file') as File | null;
  if (!file || !/\.docx$/i.test(file.name)) return NextResponse.json({ error: 'יש להעלות קובץ .docx' }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: 'הקובץ גדול מ-4MB' }, { status: 413 });
  try {
    const { entity, autoLinks } = await ingestDocx({
      buffer: Buffer.from(await file.arrayBuffer()), filename: file.name, user: user.name,
    });
    return NextResponse.json({ slug: entity.slug, title: entity.title, dependsOn: entity.dependsOn, autoLinks });
  } catch (e) {
    console.error('specbook upload', e);
    return NextResponse.json({ error: 'לא ניתן לקרוא את הקובץ — ודא שזה מסמך Word תקין' }, { status: 422 });
  }
}
