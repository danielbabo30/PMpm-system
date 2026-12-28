import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/access', '/teams-config'];

// ספר אפיון: נתיבים שמאמתים בעצמם (Webhook secret / AI token) ולכן לא דורשים עוגיית session
const SPECBOOK_SELF_AUTH = [/^\/sw\.js$/ /* PUSH-NOTIF: ה-Service Worker חייב להיות נגיש בלי התחברות */, /^\/api\/webhooks\/azure-devops$/, /^\/api\/ai\/index$/, /^\/api\/backup$/ /* authenticates with BACKUP_TOKEN */, /^\/api\/ai\/spec\/(?!export$)[^/]+$/];

// בוטים של תצוגה מקדימה לקישורים (Teams/Slack/WhatsApp...) – אין להם עוגיית session.
// מותר להם לגשת רק לעמוד /master?task=<id> כדי לקרוא את ה-metadata (שם המשימה); ה-HTML עצמו לא מכיל נתוני לוח.
const LINK_PREVIEW_UA = /SkypeUriPreview|Teams|Slackbot|WhatsApp|facebookexternalhit|Twitterbot|LinkedInBot|Discordbot|TelegramBot/i;

// ACCESS-CONTROL: תוצאות הבדיקה נשמרות בזיכרון ל-30 שניות לכל (session, נתיב, שיטה) כדי לא לפנות לשרת בכל בקשה.
type Verdict = { status: 'allow' | 'deny' | 'unauthenticated'; home?: string };
const CACHE_MS = 30_000;
const verdictCache = new Map<string, { at: number; v: Verdict }>();

async function authorize(req: NextRequest, token: string): Promise<Verdict | null> {
  const { pathname } = req.nextUrl;
  const key = `${token}|${req.method}|${pathname}`;
  const hit = verdictCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;
  try {
    const url = new URL('/api/access', req.url);
    url.searchParams.set('path', pathname);
    url.searchParams.set('method', req.method);
    const res = await fetch(url, { headers: { cookie: `pm-session=${token}` }, cache: 'no-store' });
    if (!res.ok) return null;
    const v = (await res.json()) as Verdict;
    if (verdictCache.size > 500) verdictCache.clear();
    verdictCache.set(key, { at: Date.now(), v });
    return v;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname === '/master' &&
    req.nextUrl.searchParams.has('task') &&
    LINK_PREVIEW_UA.test(req.headers.get('user-agent') ?? '')
  ) {
    return NextResponse.next();
  }

  // Allow public paths and Next.js internals
  if (
    PUBLIC_PATHS.some(p => pathname.startsWith(p)) ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    SPECBOOK_SELF_AUTH.some(r => r.test(pathname))
  ) {
    return NextResponse.next();
  }

  const session = req.cookies.get('pm-session')?.value;

  if (!session) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  // ACCESS-CONTROL: אימות session אמיתי + הרשאות לפי נתיב (lib/access.ts)
  const isApi = pathname.startsWith('/api/');
  const verdict = await authorize(req, session);
  if (!verdict) {
    return isApi
      ? NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
      : new NextResponse('Service unavailable', { status: 503 });
  }
  if (verdict.status === 'unauthenticated') {
    if (isApi) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const res = NextResponse.redirect(new URL('/login', req.url));
    res.cookies.delete('pm-session');
    return res;
  }
  if (verdict.status === 'deny') {
    if (isApi) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const dest = verdict.home && verdict.home !== pathname ? verdict.home : '/login';
    return NextResponse.redirect(new URL(dest, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
