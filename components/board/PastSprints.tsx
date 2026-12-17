'use client';

import { useEffect, useState } from 'react';
import type { Sprint, Task } from '@/lib/types';
import { sprintTitle } from '@/lib/sprintLabel';
import { useTaskModal } from '@/lib/taskModalContext';

interface Props { team?: string; max?: number; show?: boolean }

/** Read-only columns of the most recently closed sprints (shown before the current sprint). */
export default function PastSprints({ team = 'Development', max = 2, show = true }: Props) {
  const { openTask } = useTaskModal();
  const [cols, setCols] = useState<{ sprint: Sprint; tasks: Task[] }[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/archive/sprints');
        if (!res.ok) return;
        const list: Sprint[] = await res.json();
        const picked = (Array.isArray(list) ? list : []).slice(0, max).reverse(); // oldest first
        const withTasks = await Promise.all(picked.map(async sprint => {
          const r = await fetch(`/api/archive/sprints/${sprint.id}/tasks`);
          const all: Task[] = r.ok ? await r.json() : [];
          return { sprint, tasks: (Array.isArray(all) ? all : []).filter(t => !team || t.responsible_team === team) };
        }));
        setCols(withTasks);
      } catch { /* ignore */ }
    })();
  }, [team, max]);

  if (!show || cols.length === 0) return null;

  return (
    <>
      {cols.map(({ sprint, tasks }) => (
        <div key={sprint.id} className="flex flex-col min-w-[240px] w-64 flex-shrink-0">
          <div className="flex items-center justify-between px-3 py-2.5 bg-gray-50 rounded-t-xl border border-b-0 border-gray-200 border-t-2 border-t-gray-400">
            <div className="flex flex-col">
              <span className="text-[10px] leading-none font-semibold text-gray-400 mb-0.5">סגור</span>
              <span className="text-sm font-semibold text-gray-500">{sprintTitle(sprint, sprint.name)}</span>
            </div>
            <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full tabular-nums">{tasks.length}</span>
          </div>
          <div className="min-h-[80px] max-h-[50vh] overflow-y-auto flex flex-col gap-2 p-2 rounded-b-xl border border-t-0 border-gray-200 bg-gray-50">
            {tasks.length === 0 && <div className="text-xs text-gray-300 text-center py-4">ריק</div>}
            {tasks.map(t => (
              <button key={t.id} onClick={() => openTask(String(t.id))}
                className="text-right text-sm text-gray-600 bg-white border border-gray-200 rounded-lg px-3 py-2 hover:border-gray-300">
                {t.title}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
