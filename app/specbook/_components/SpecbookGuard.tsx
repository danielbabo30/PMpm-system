'use client';
import { useCurrentUser } from '@/lib/userContext';
import { canUseSpecbook } from '@/lib/specbook/access';

// חוסם את התצוגה למי שאינו מורשה (האכיפה האמיתית נעשית גם בשרת ב-requireUser)
export default function SpecbookGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useCurrentUser();
  if (loading) return null;
  if (!canUseSpecbook(user)) {
    return <div className="p-10 text-center text-gray-500 text-sm">אין לך הרשאה לצפות בספר האפיון.</div>;
  }
  return <>{children}</>;
}
