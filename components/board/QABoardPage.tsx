'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { useTaskModal } from '@/lib/taskModalContext';
import { sprintTitle } from '@/lib/sprintLabel';
import type { Task, Sprint, TaskStatus } from '@/lib/types';
import LeadBoardPage, { CardView, ViewModeContext, StageSavedContext, sortForColumn } from './LeadBoardPage';
import QASummary from './QASummary';
import QAViewSwitch from './QAViewSwitch';

const SPRINT_STATUSES: TaskStatus[] = ['Current Sprint', 'Next Sprint', 'Sprint After Next'];
const PAST_COUNT = 3;

interface Col { key: string; title: string; tag?: string; past: boolean; tasks: Task[] }

function QAOverview() {
  const { openTask } = useTaskModal();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [past, setPast] = useState<{ sprint: Sprint; tasks: Task[] }[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [tRes, sRes, aRes] = await Promise.all([
      fetch('/api/tasks?team=Development'),
      fetch('/api/sprints'),
      fetch('/api/archive/sprints'),
    ]);
    const t = await tRes.json().catch(() => []);
    const s = await sRes.json().catch(() => []);
    const a: Sprint[] = aRes.ok ? await aRes.json().catch(() => []) : [];
    setTasks(Array.isArray(t) ? t : []);
    setSprints(Array.isArray(s) ? s : []);
    const picked = (Array.isArray(a) ? a : []).slice(0, PAST_COUNT).reverse(); // oldest first
    const withTasks = await Promise.all(picked.map(async sprint => {
      const r = await fetch(`/api/archive/sprints/${sprint.id}/tasks`);
      const all: Task[] = r.ok ? await r.json().catch(() => []) : [];
      return { sprint, tasks: (Array.isArray(all) ? all : []).filter(x => x.responsible_team === 'Development') };
    }));
    setPast(withTasks);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // after a marker is saved: patch local state at once (summary updates immediately), then re-sync
  const onStageSaved = useCallback((id: string, patch: Partial<Task>) => {
    const apply = (ts: Task[]) => ts.map(t => t.id === id ? { ...t, ...patch } : t);
    setTasks(apply);
    setPast(prev => prev.map(p => ({ ...p, tasks: apply(p.tasks) })));
    load();
  }, [load]);

  const cols: Col[] = useMemo(() => {
    const pastCols: Col[] = past.map(({ sprint, tasks: ts }) => ({
      key: `p${sprint.id}`, title: sprintTitle(sprint, sprint.name), tag: 'סגור', past: true, tasks: ts,
    }));
    const liveCols: Col[] = SPRINT_STATUSES.map((status, order) => ({
      key: `o${order}`,
      title: sprintTitle(sprints.find(s => s.sprint_order === order) ?? null, ['ספרינט נוכחי', 'ספרינט הבא', 'ספרינט הבא הבא'][order]),
      tag: order === 0 ? 'נוכחי' : undefined,
      past: false,
      tasks: tasks.filter(t =>
        t.status === status || (t.sprint_plan === status && t.responsible_team !== 'Development')),
    }));
    return [...pastCols, ...liveCols];
  }, [past, sprints, tasks]);


  return (
    <ViewModeContext.Provider value="qa">
    <StageSavedContext.Provider value={onStageSaved}>
      <div className="flex flex-col h-full overflow-hidden [&_[data-testid^=lead-card]]:!cursor-pointer" dir="rtl">
        <div className="flex items-center justify-between px-6 py-4 border-b bg-white flex-shrink-0">
          <div className="flex items-center gap-2 flex-1 justify-start">
            <QAViewSwitch view="overview" />
            <button onClick={load} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" aria-label="רענון">
              <RefreshCw size={16} />
            </button>
          </div>
          <h1 className="text-xl font-bold text-gray-800">בדיקות</h1>
          <div className="flex-1 flex justify-end">
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">טוען...</div>
        ) : (
          <div className="flex-1 overflow-auto p-4">
            <QASummary groups={cols.map(c => ({ key: c.key, label: c.title, tasks: c.tasks, past: c.past }))} />
            <div className="flex gap-4 overflow-x-auto pb-3 items-start">
              {cols.map(col => (
                <div key={col.key} className={`flex flex-col flex-shrink-0 ${col.past ? 'w-72' : 'w-64'}`} data-testid={`qa-col-${col.key}`}>
                  <div className={`flex items-center justify-between px-3 py-2.5 rounded-t-xl border border-b-0 border-gray-200 border-t-2 ${
                    col.past ? 'bg-gray-50 border-t-gray-500' : col.tag === 'נוכחי' ? 'bg-white border-t-emerald-500' : 'bg-white border-t-slate-300'
                  }`}>
                    <div className="flex flex-col">
                      {col.tag && <span className={`text-[10px] leading-none font-semibold mb-0.5 ${col.past ? 'text-gray-400' : 'text-emerald-600'}`}>{col.tag}</span>}
                      <span className={`text-sm font-semibold ${col.past ? 'text-gray-700' : col.tag === 'נוכחי' ? 'text-emerald-700' : 'text-gray-600'}`}>{col.title}</span>
                    </div>
                    <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full tabular-nums">{col.tasks.length}</span>
                  </div>
                  <div className="min-h-[120px] max-h-[65vh] overflow-y-auto flex flex-col gap-2 p-2 rounded-b-xl border border-t-0 border-gray-200 bg-white">
                    {sortForColumn(col.tasks).map(t => (
                      <CardView key={t.id} task={t} side="both" onOpen={() => openTask(String(t.id), load)} />
                    ))}
                    {col.tasks.length === 0 && (
                      <div className="flex-1 flex items-center justify-center text-xs text-gray-300 py-6 select-none">ריק</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </StageSavedContext.Provider>
    </ViewModeContext.Provider>
  );
}

function QAInner() {
  const params = useSearchParams();
  return params.get('view') === 'dev' ? <LeadBoardPage mode="qa" /> : <QAOverview />;
}

export default function QABoardPage() {
  return (
    <Suspense fallback={null}>
      <QAInner />
    </Suspense>
  );
}
