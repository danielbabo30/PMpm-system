import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB, UserModel, createSession } from '@/db/mongodb';

// ── Brute-force protection (in-memory per instance) ───────────────────────
// Max 5 failed attempts per IP within 15 minutes → block for 15 minutes
const WINDOW_MS   = 15 * 60 * 1000; // 15 min
const MAX_FAILS   = 5;
interface Attempt { count: number; first: number; blockedUntil?: number }
const attempts = new Map<string, Attempt>();

function getIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    req.headers.get('x-real-ip') ??
    'unknown'
  );
}

function checkRateLimit(ip: string): { blocked: boolean; retryAfter?: number } {
  const now  = Date.now();
  const data = attempts.get(ip);

  if (data?.blockedUntil && now < data.blockedUntil) {
    return { blocked: true, retryAfter: Math.ceil((data.blockedUntil - now) / 1000) };
  }

  return { blocked: false };
}

function recordFailure(ip: string) {
  const now  = Date.now();
  const data = attempts.get(ip);

  if (!data || now - data.first > WINDOW_MS) {
    attempts.set(ip, { count: 1, first: now });
    return;
  }

  data.count += 1;
  if (data.count >= MAX_FAILS) {
    data.blockedUntil = now + WINDOW_MS;
  }
}

function recordSuccess(ip: string) {
  attempts.delete(ip);
}

export async function POST(req: NextRequest) {
  // Rate limit check
  const ip = getIp(req);
  const limit = checkRateLimit(ip);
  if (limit.blocked) {
    return NextResponse.json(
      { error: `יותר מדי ניסיונות כושלים. נסה שוב בעוד ${Math.ceil((limit.retryAfter ?? 0) / 60)} דקות.` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } },
    );
  }

  await connectDB();

  const { email, password } = await req.json();

  if (!email || !password) {
    return NextResponse.json({ error: 'נדרשים מייל וסיסמה' }, { status: 400 });
  }

  const user = await UserModel.findOne({ email: email.trim() });

  if (!user || !user.password_hash) {
    recordFailure(ip);
    return NextResponse.json({ error: 'מייל או סיסמה שגויים' }, { status: 401 });
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    recordFailure(ip);
    return NextResponse.json({ error: 'מייל או סיסמה שגויים' }, { status: 401 });
  }

  recordSuccess(ip);
  const token = await createSession(user.id);

  const res = NextResponse.json({ success: true, name: user.name, role: user.role ?? null });
  res.cookies.set('pm-session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60,
    path: '/',
  });
  return res;
}
