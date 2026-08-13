'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCurrentUser } from '@/lib/userContext';
import ManagementBoardPage from '@/components/board/ManagementBoardPage';

export default function ManagementPage() {
  const { user, loading } = useCurrentUser();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user && user.is_admin !== 1) {
      router.replace('/');
    }
  }, [user, loading, router]);

  if (loading) return null;
  if (!user || user.is_admin !== 1) return null;

  return <ManagementBoardPage />;
}
