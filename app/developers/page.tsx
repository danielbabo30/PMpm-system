'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCurrentUser } from '@/lib/userContext';
import LeadBoardPage from '@/components/board/LeadBoardPage';

const DEVELOPER_ROLES = ['מפתח Be', 'מפתח Fe', 'Fs'];

// Screen for developers only (admins may open it by address, to check it).
export default function DevelopersPage() {
  const { user, loading } = useCurrentUser();
  const router = useRouter();
  const allowed = !!user && (user.is_admin === 1 || DEVELOPER_ROLES.includes(user.role ?? ''));

  useEffect(() => {
    if (!loading && user && !allowed) router.replace('/master');
  }, [user, loading, allowed, router]);

  if (loading || !allowed) return null;
  return <LeadBoardPage mode="developers" />;
}
