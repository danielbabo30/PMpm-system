'use client';

import Link from 'next/link';

/** Toggle between the two QA views: overview (מבט על) and by developer (לפי מפתח). */
export default function QAViewSwitch({ view }: { view: 'overview' | 'dev' }) {
  const cls = (on: boolean) =>
    `px-4 py-2 text-sm font-medium transition-colors ${on ? 'bg-blue-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`;
  return (
    <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden" dir="rtl">
      <Link href="/qa" className={cls(view === 'overview')}>מבט על</Link>
      <Link href="/qa?view=dev" className={cls(view === 'dev')}>לפי מפתח</Link>
    </div>
  );
}
