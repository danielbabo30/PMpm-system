// SPECBOOK — מי מורשה להשתמש בספר האפיון: מנהל מערכת, ראש צוות (כל תפקיד שמכיל "ראש צוות"), ומנתח מערכות (מאפיין).
// לשינוי ההרשאה — מעדכנים רק כאן.
export const SPECBOOK_ROLES = ['מנתח מערכות'];

export function canUseSpecbook(u?: { is_admin?: number | null; role?: string | null } | null): boolean {
  if (!u) return false;
  if (u.is_admin === 1) return true;
  const role = u.role ?? '';
  return SPECBOOK_ROLES.includes(role) || role.includes('ראש צוות');
}
