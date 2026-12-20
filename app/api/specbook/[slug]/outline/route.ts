import { NextRequest, NextResponse } from 'next/server';
import { requireUser, unauthorized } from '@/lib/specbook/auth';
import { models } from '@/lib/specbook/db';
import { outline, pickVersion } from '@/lib/specbook/service';

// כותרות האפיון (לבחירת סעיפים להטמעה)
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await requireUser(req))) return unauthorized();
  const { slug } = await params;
  const e = await models().Entity.findOne({ slug }).lean<Record<string, any>>();
  const v = e && pickVersion(e);
  if (!e || !v) return NextResponse.json({ error: 'לא נמצא' }, { status: 404 });
  return NextResponse.json({ title: e.title, headings: outline(v.htmlContent ?? '') });
}
