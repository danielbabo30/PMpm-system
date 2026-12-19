import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';

// כרטיס תצוגה מקדימה ל-[[slug]] (ריחוף על קישור)
export async function GET(req: NextRequest) {
  if (!(await requireUser(req))) return unauthorized();
  const slug = req.nextUrl.searchParams.get('slug') ?? '';
  const e = await models().Entity.findOne({ slug }, { versions: 0 }).lean<Record<string, any>>();
  if (!e) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  return NextResponse.json({ slug: e.slug, title: e.title, type: e.type, status: e.status });
}
