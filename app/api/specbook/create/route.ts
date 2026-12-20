import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { createBlank } from '@/lib/specbook/service';

// יצירת מסמך חדש (כתיבה באתר, בלי Word)
export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!user) return unauthorized();
  const { title } = await req.json().catch(() => ({}));
  if (typeof title !== 'string' || !title.trim()) return NextResponse.json({ error: 'יש להזין שם למסמך' }, { status: 400 });
  const e = await createBlank({ title: title.slice(0, 200), user: user.name });
  return NextResponse.json({ slug: e.slug, title: e.title });
}
