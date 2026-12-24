'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useCurrentUser } from '@/lib/userContext';
import { useNotifications } from '@/lib/notificationsContext';
import { LogOut, Bell, Archive, FileText, ChevronDown } from 'lucide-react';
import ClientReportModal from '@/components/board/ClientReportModal';
import ImportExportModal from '@/components/board/ImportExportModal';
import GlobalSearch from '@/components/ui/GlobalSearch';
import { canUseSpecbook } from '@/lib/specbook/access'; // SPECBOOK

export default function NavBar() {
  const { user, loading } = useCurrentUser();
  const { toggle: toggleNotif, unreadCount } = useNotifications();
  const router   = useRouter();
  const pathname = usePathname();
  const [reportOpen,       setReportOpen]       = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const teamRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  // close the dropdowns on outside click / navigation
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (teamRef.current && !teamRef.current.contains(e.target as Node)) setTeamOpen(false);
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  useEffect(() => { setTeamOpen(false); }, [pathname]);

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  // עיצוב לפני איפיון
  const allItems = [
    { href: '/master',   label: 'תצוגה כללית', key: 'can_see_master' },
    { href: '/design',   label: 'עיצוב',       key: 'can_see_design' },
    { href: '/spec',     label: 'איפיון',      key: 'can_see_spec'   },
    { href: '/dev/lead', label: 'פיתוח',       key: 'can_see_dev'    },
    { href: '/qa',       label: 'בדיקות',      key: 'can_see_qa'     },
    { href: '/specbook', label: 'ספר אפיון',   key: 'can_see_spec'   }, // SPECBOOK — ענף specs בלבד
  ] as const;

  // moved into the user menu (above "התנתק")
  const userMenuItems = [
    { href: '/users',      label: 'ניהול משתמשים' },
    { href: '/holidays',   label: 'ניהול חופשות'  },
  ];
  const canAdmin = user?.is_admin === 1 || user?.role === 'ראש צוות פיתוח';

  const isDeveloper = !!user?.role && ['מפתח Be', 'מפתח Fe', 'Fs'].includes(user.role);
  const navItems = user
    ? [
        ...allItems.filter(item => item.href === '/specbook' ? canUseSpecbook(user) : (user.is_admin === 1 || user[item.key] === 1)),
        ...(isDeveloper ? [{ href: '/developers', label: 'מפתחים', key: 'can_see_dev' as const }] : []),
      ]
    : [];

  // ספר אפיון is its own button; the team dropdown lists the rest
  const specbookItem = navItems.find(i => i.href === '/specbook');
  const teamItems = navItems.filter(i => i.href !== '/specbook');

  // "PM System" → general view if allowed, otherwise the first screen the user can open
  const homeHref = navItems.find(i => i.href === '/master')?.href ?? navItems[0]?.href ?? '/';
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/') || (href === '/dev/lead' && pathname === '/dev');

  // not signed in (e.g. the login page) → no menu at all
  if (!loading && !user) return null;

  return (
    <>
      <nav className="bg-white border-b shadow-sm sticky top-0 z-40">
        <div className="flex items-center gap-1 px-4 h-14">
          <Link href={homeHref} className="text-base font-bold text-gray-800 ml-4 hover:text-blue-600 transition-colors">PM System</Link>

          {/* Team dropdown — only when the user can open more than one screen */}
          {teamItems.length > 1 && (
            <div className="relative" ref={teamRef}>
              <button
                onClick={() => setTeamOpen(o => !o)}
                aria-haspopup="menu"
                aria-expanded={teamOpen}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  teamOpen || teamItems.some(i => isActive(i.href)) ? 'text-blue-600 bg-blue-50' : 'text-gray-600 hover:text-blue-600 hover:bg-blue-50'
                }`}
              >
                צוות
                <ChevronDown size={14} className={`transition-transform ${teamOpen ? 'rotate-180' : ''}`} />
              </button>
              {teamOpen && (
                <div role="menu" className="absolute top-full right-0 mt-1 min-w-[170px] bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-50">
                  {teamItems.map(({ href, label }) => (
                    <Link
                      key={href}
                      href={href}
                      role="menuitem"
                      className={`block px-4 py-2 text-sm transition-colors ${
                        isActive(href) ? 'text-blue-600 bg-blue-50 font-medium' : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ספר אפיון — between the team menu and ניהול כללי */}
          {specbookItem && (
            <Link
              href="/specbook"
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                isActive('/specbook') ? 'text-blue-600 bg-blue-50' : 'text-gray-600 hover:text-blue-600 hover:bg-blue-50'
              }`}
            >
              {specbookItem.label}
            </Link>
          )}

          {/* ניהול כללי — next to the team menu */}
          {canAdmin && (
            <Link
              href="/management"
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                pathname === '/management' ? 'text-purple-600 bg-purple-50' : 'text-gray-600 hover:text-purple-600 hover:bg-purple-50'
              }`}
            >
              ניהול כללי
            </Link>
          )}

          {/* Spacer */}
          <div className="flex-1" />

          {/* Global search */}
          <GlobalSearch />

          {/* דוח סיכום — left side, visible to dev users */}
          {user && (user.is_admin === 1 || user.can_see_dev === 1) && (
            <button
              onClick={() => setReportOpen(true)}
              title="דוח סיכום"
              aria-label="דוח סיכום"
              className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                reportOpen
                  ? 'text-blue-600 bg-blue-50'
                  : 'text-gray-600 hover:text-blue-600 hover:bg-blue-50'
              }`}
            >
              <FileText size={18} />
            </button>
          )}

          {/* Archive — left side, visible to dev users */}
          {user && (user.is_admin === 1 || user.can_see_dev === 1) && (
            <Link
              href="/archive"
              title="ארכיון"
              aria-label="ארכיון"
              className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                pathname === '/archive'
                  ? 'text-purple-600 bg-purple-50'
                  : 'text-gray-600 hover:text-purple-600 hover:bg-purple-50'
              }`}
            >
              <Archive size={18} />
            </Link>
          )}

          {/* Bell */}
          <button
            onClick={toggleNotif}
            className="relative p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="התראות"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-0.5">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Current user */}
          {!loading && user && (
            <div className="flex items-center gap-2">
              <div className="relative" ref={userRef}>
                <button
                  onClick={() => setUserOpen(o => !o)}
                  aria-haspopup="menu"
                  aria-expanded={userOpen}
                  className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                >
                  <div className="w-5 h-5 rounded-full bg-blue-200 text-blue-800 flex items-center justify-center text-xs font-bold">
                    {user.name[0]}
                  </div>
                  {user.name}
                </button>
                {userOpen && (
                  <div role="menu" className="absolute top-full left-0 mt-1 min-w-full bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-50">
                    {(canAdmin || user.is_admin === 1) && (
                      <>
                        {canAdmin && userMenuItems.map(({ href, label }) => (
                          <Link
                            key={href}
                            href={href}
                            role="menuitem"
                            onClick={() => setUserOpen(false)}
                            className={`block px-4 py-2 text-sm whitespace-nowrap transition-colors ${
                              pathname === href ? 'text-purple-600 bg-purple-50 font-medium' : 'text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            {label}
                          </Link>
                        ))}
                        {user.is_admin === 1 && (
                          <button
                            role="menuitem"
                            onClick={() => { setUserOpen(false); setImportExportOpen(true); }}
                            className="w-full text-start px-4 py-2 text-sm whitespace-nowrap text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            גיבוי משימות
                          </button>
                        )}
                        <div className="my-1 border-t border-gray-100" />
                      </>
                    )}
                    <button
                      role="menuitem"
                      onClick={logout}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors whitespace-nowrap"
                    >
                      <LogOut size={15} />
                      התנתק
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </nav>

      {reportOpen && <ClientReportModal onClose={() => setReportOpen(false)} />}
      {importExportOpen && (
        <ImportExportModal
          onClose={() => setImportExportOpen(false)}
          onImported={() => { setImportExportOpen(false); router.refresh(); }}
        />
      )}
    </>
  );
}
