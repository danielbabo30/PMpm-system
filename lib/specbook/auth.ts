import { NextRequest, NextResponse } from 'next/server';
import { connectDB, getUserBySession } from '@/db/mongodb';
import { canUseSpecbook } from '@/lib/specbook/access';

/** משתמש מחובר דרך עוגיית ה-session של המערכת */
export async function requireUser(req: NextRequest) {
  await connectDB();
  const token = req.cookies.get('pm-session')?.value;
  const user = token ? (await getUserBySession(token)) ?? null : null;
  return canUseSpecbook(user) ? user : null; // רק מנהל / ראש צוות / מנתח מערכות
}

export const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

/** גישה ל-AI: או משתמש מחובר, או Bearer token (SPECBOOK_AI_TOKEN) עבור Claude Code / MCP */
export async function requireUserOrAiToken(req: NextRequest): Promise<boolean> {
  const expected = process.env.SPECBOOK_AI_TOKEN;
  const h = req.headers.get('authorization') ?? '';
  if (expected && h === `Bearer ${expected}`) return true;
  return !!(await requireUser(req));
}
