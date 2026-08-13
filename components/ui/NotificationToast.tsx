'use client';

import { useRouter } from 'next/navigation';
import { Bell, X } from 'lucide-react';
import { useNotifications } from '@/lib/notificationsContext';
import { fmtTimestamp } from '@/lib/dateUtils';

function TypeBadge({ type }: { type: string }) {
  if (type === 'mention')
    return <span className="text-sm px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-600">@ תיוג</span>;
  if (type === 'checklist')
    return <span className="text-sm px-2 py-0.5 rounded-full font-bold bg-purple-100 text-purple-600">☑ רשימה</span>;
  return <span className="text-sm px-2 py-0.5 rounded-full font-bold bg-green-100 text-green-600">→ עדכון</span>;
}

export default function NotificationToast() {
  const { toastQueue, dismissToast } = useNotifications();
  const router = useRouter();

  if (toastQueue.length === 0) return null;

  const isSingle = toastQueue.length === 1;
  const current = toastQueue[0];

  const handleNavigate = (n: typeof current) => {
    dismissToast(n.id);
    if (n.link) router.push(n.link);
  };

  const dismissAll = () => {
    toastQueue.forEach(n => dismissToast(n.id));
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center" dir="rtl">
      {/* Dark backdrop — no click-to-close */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Toast card */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top accent bar */}
        <div className="h-1.5 bg-gradient-to-l from-blue-500 to-indigo-500 w-full" />

        <div className="px-6 py-5 flex flex-col gap-4">
          {/* Header */}
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
              <Bell size={18} className="text-blue-600" />
            </div>
            <p className="flex-1 text-xs font-semibold text-gray-400 uppercase tracking-wide">
              {isSingle ? 'התראה חדשה' : `${toastQueue.length} התראות חדשות`}
            </p>
            <TypeBadge type={current.type} />
          </div>

          {/* Single notification */}
          {isSingle && (
            <p className="text-base font-semibold text-gray-900 leading-snug text-right">
              {current.message}
            </p>
          )}

          {/* Multiple notifications — list */}
          {!isSingle && (
            <div className="flex flex-col divide-y divide-gray-100 max-h-60 overflow-y-auto -mx-6 px-6">
              {toastQueue.map(n => (
                <div key={n.id} className="py-3 flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 leading-snug">{n.message}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{fmtTimestamp(n.created_at)}</p>
                  </div>
                  {n.link && (
                    <button
                      onClick={() => handleNavigate(n)}
                      className="shrink-0 text-xs text-blue-500 hover:text-blue-700 font-semibold whitespace-nowrap"
                    >
                      עבור ←
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            {isSingle && current.link && (
              <button
                onClick={() => handleNavigate(current)}
                className="flex-1 flex items-center justify-center gap-1.5 bg-blue-500 hover:bg-blue-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors"
              >
                עבור למשימה ←
              </button>
            )}
            <button
              onClick={isSingle ? () => dismissToast(current.id) : dismissAll}
              className={`flex items-center justify-center gap-1.5 text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors border border-gray-200 text-gray-600 hover:bg-gray-50 ${
                isSingle && current.link ? '' : 'flex-1'
              }`}
            >
              <X size={15} />
              סגור הכל
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
