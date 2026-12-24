import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/teams-config'];

// ספר אפיון: נתיבים שמאמתים בעצמם (Webhook secret / AI token) ולכן לא דורשים עוגיית session
const SPECBOOK_SELF_AUTH = [/^\/sw\.js$/ /* PUSH-NOTIF: ה-Service Worker חייב להיות נגיש בלי התחברות */, /^\/api\/webhooks\/azure-devops$/, /^\/api\/ai\/index$/, /^\/api\/backup$/ /* authenticates with BACKUP_TOKEN */, /^\/api\/ai\/spec\/(?!export$)[^/]+$/];

// בוטים של תצוגה מקדימה לקישורים (Teams/Slack/WhatsApp...) – אין להם עוגיית session.
// מותר להם לגשת רק לעמוד /master?task=<id> כדי לקרוא את ה-metadata (שם המשימה); ה-HTML עצמו לא מכיל נתוני לוח.
const LINK_PREVIEW_UA = /SkypeUriPreview|Teams|Slackbot|WhatsApp|facebookexternalhit|Twitterbot|LinkedInBot|Discordbot|TelegramBot/i;

export function middleware(req: NextRequest) {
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

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
