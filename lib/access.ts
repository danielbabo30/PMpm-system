// ACCESS-CONTROL — מקור האמת היחיד ל"מי רואה מה". משמש את ה-middleware (דרך /api/auth/authorize) ואת ה-NavBar.
// ללא תלות ב-DB, כדי שיהיה בטוח לשימוש בכל סביבה.
import { canUseSpecbook } from '@/lib/specbook/access';

export interface AccessUser {
  is_admin?: number | null;
  role?: string | null;
  can_see_master?: number | null;
  can_see_spec?: number | null;
  can_see_design?: number | null;
  can_see_dev?: number | null;
  can_see_qa?: number | null;
}

export const DEVELOPER_ROLES = ['מפתח Be', 'מפתח Fe', 'Fs'];

const isAdmin = (u: AccessUser) => u.is_admin === 1;
export const isLead = (u: AccessUser) => isAdmin(u) || u.role === 'ראש צוות פיתוח';
const screen = (key: keyof AccessUser) => (u: AccessUser) => isAdmin(u) || u[key] === 1;

interface Rule { re: RegExp; methods?: string[]; check: (u: AccessUser) => boolean }

// עמודים
const PAGE_RULES: Rule[] = [
  { re: /^\/master(\/|$)/,     check: screen('can_see_master') },
  { re: /^\/design(\/|$)/,     check: screen('can_see_design') },
  { re: /^\/spec(\/|$)/,       check: screen('can_see_spec') },
  { re: /^\/dev(\/|$)/,        check: screen('can_see_dev') },
  { re: /^\/qa(\/|$)/,         check: screen('can_see_qa') },
  { re: /^\/specbook(\/|$)/,   check: canUseSpecbook },
  { re: /^\/archive(\/|$)/,    check: screen('can_see_dev') },
  { re: /^\/management(\/|$)/, check: isAdmin },
  { re: /^\/users(\/|$)/,      check: isLead },
  { re: /^\/holidays(\/|$)/,   check: isLead },
  { re: /^\/developers(\/|$)/, check: u => isAdmin(u) || DEVELOPER_ROLES.includes(u.role ?? '') },
];

// API — כל מה שלא מופיע כאן דורש לפחות session תקף
const MUTATING = ['POST', 'PUT', 'PATCH', 'DELETE'];
const API_RULES: Rule[] = [
  { re: /^\/api\/specbook(\/|$)/,   check: canUseSpecbook },
  { re: /^\/api\/holidays(\/|$)/,   methods: MUTATING, check: isLead },
  { re: /^\/api\/test-email(\/|$)/, check: isAdmin },
];

/** האם המשתמש מורשה לנתיב. 'allow' / 'deny'. (קיום session נבדק בנפרד) */
export function checkAccess(u: AccessUser, pathname: string, method: string): 'allow' | 'deny' {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const rules = p.startsWith('/api/') ? API_RULES : PAGE_RULES;
  for (const r of rules) {
    if (!r.re.test(p)) continue;
    if (r.methods && !r.methods.includes(method.toUpperCase())) continue;
    if (!r.check(u)) return 'deny';
  }
  return 'allow';
}

/** המסך הראשון שהמשתמש רשאי לפתוח (יעד הפניה כשנחסם) */
export function homeFor(u: AccessUser): string {
  for (const p of ['/master', '/design', '/spec', '/dev/lead', '/qa', '/developers', '/specbook']) {
    if (checkAccess(u, p, 'GET') === 'allow') return p;
  }
  return '/login';
}
