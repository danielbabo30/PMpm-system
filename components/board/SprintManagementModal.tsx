'use client';

import { X, ChevronDown, ChevronUp } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import type { Sprint, Task, Holiday } from '@/lib/types';
import { fmtDate, countWorkDays, countDaysOffInSprint } from '@/lib/dateUtils';
import { useTaskModal } from '@/lib/taskModalContext';
import { sideProgress } from '@/lib/progress';

import { sprintTitle } from '@/lib/sprintLabel';
interface Props {
  sprint: Sprint;
  tasks: Task[];       // tasks already filtered to this sprint status
  onClose: () => void;
  onRefresh: () => void;
}

interface DevGroup {
  devId: number;
  devName: string;
  tasks: Task[];
}

function buildDevGroups(tasks: Task[]): DevGroup[] {
  const map = new Map<number, DevGroup>();

  const ensure = (id: number, name: string) => {
    if (!map.has(id)) map.set(id, { devId: id, devName: name, tasks: [] });
    return map.get(id)!;
  };

  for (const t of tasks) {
    if (t.backend_dev_id && t.backend_dev_name) {
      const g = ensure(t.backend_dev_id, t.backend_dev_name);
      if (!g.tasks.some(x => x.id === t.id)) g.tasks.push(t);
    }
    if (t.frontend_dev_id && t.frontend_dev_name) {
      const g = ensure(t.frontend_dev_id, t.frontend_dev_name);
      if (!g.tasks.some(x => x.id === t.id)) g.tasks.push(t);
    }
  }

  return Array.from(map.values()).sort((a, b) => a.devName.localeCompare(b.devName, 'he'));
}

function devProgressOf(t: Task, devId: number): number {
  const isBe = t.backend_dev_id === devId;
  const isFe = t.frontend_dev_id === devId;
  if (isBe && isFe) return Math.round((sideProgress(t, 'backend') + sideProgress(t, 'frontend')) / 2);
  if (isBe) return sideProgress(t, 'backend');
  return sideProgress(t, 'frontend');
}

function progressColor(p: number) {
  if (p === 100) return 'bg-green-500';
  if (p >= 70)  return 'bg-blue-500';
  if (p >= 40)  return 'bg-amber-400';
  return 'bg-gray-300';
}

function DateRow({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-gray-500 w-28 shrink-0">{label}</span>
      <span className="text-sm font-medium text-gray-800">{fmtDate(value)}</span>
    </div>
  );
}

// Returns YYYY-MM-DD for the day before a given date string
function prevDay(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function SprintManagementModal({ sprint, tasks, onClose, onRefresh }: Props) {
  const { openTask } = useTaskModal();
  // Progress per (task, developer) work item; developer id 0 = unassigned task
  const [localProgress, setLocalProgress] = useState<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    for (const g of buildDevGroups(tasks)) {
      for (const t of g.tasks) m[`${t.id}:${g.devId}`] = devProgressOf(t, g.devId);
    }
    for (const t of tasks.filter(x => !x.backend_dev_id && !x.frontend_dev_id)) m[`${t.id}:0`] = t.progress ?? 0;
    return m;
  });
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [holidays,  setHolidays]  = useState<Holiday[]>([]);

  useEffect(() => {
    fetch('/api/holidays').then(r => r.json()).then(d => setHolidays(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  // Dev period: start_date → day before testing_start_date (fallback: code_freeze_date)
  const devEnd = sprint.testing_start_date
    ? prevDay(sprint.testing_start_date)
    : sprint.code_freeze_date ?? null;

  const sprintDays = (sprint.start_date && devEnd)
    ? countWorkDays(sprint.start_date, devEnd) - countDaysOffInSprint(holidays, sprint.start_date, devEnd)
    : null;

  const today = todayISO();
  const remainingDays = (sprint.start_date && devEnd)
    ? today > devEnd
      ? 0
      : countWorkDays(today > sprint.start_date ? today : sprint.start_date, devEnd)
        - countDaysOffInSprint(holidays, today > sprint.start_date ? today : sprint.start_date, devEnd)
    : null;

  const groups = buildDevGroups(tasks);
  const unassigned = tasks.filter(t => !t.backend_dev_id && !t.frontend_dev_id);

  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const patchProgress = (task: Task, devId: number, val: number) => {
    const key = `${task.id}:${devId}`;
    setLocalProgress(prev => ({ ...prev, [key]: val }));
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(async () => {
      const body: Record<string, number> = {};
      if (devId === 0) {
        body.progress = val;
      } else {
        if (task.backend_dev_id === devId)  body.backend_progress  = val;
        if (task.frontend_dev_id === devId) body.frontend_progress = val;
      }
      await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      onRefresh();
    }, 300);
  };

  const progressValues = Object.values(localProgress);
  const sprintProgress = progressValues.length
    ? Math.round(progressValues.reduce((s, v) => s + v, 0) / progressValues.length)
    : 0;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        dir="rtl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b bg-gray-50 rounded-t-2xl flex-shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-gray-800">{sprintTitle(sprint)}</h2>
            {/* Overall sprint progress */}
            <div className="flex items-center gap-2">
              <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${progressColor(sprintProgress)}`}
                  style={{ width: `${sprintProgress}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-gray-600 tabular-nums">{sprintProgress}%</span>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100">
            <X size={18} />
          </button>
        </div>

        {/* Dates */}
        <div className="px-6 py-4 border-b flex-shrink-0">
          <div className="grid grid-cols-2 gap-x-8 gap-y-2">
            <DateRow label="תחילת פיתוח"   value={sprint.start_date} />
            <DateRow label="קוד פריז"       value={sprint.code_freeze_date} />
            <DateRow label="תחילת בדיקות"  value={sprint.testing_start_date} />
            <DateRow label="סיום בדיקות"   value={sprint.testing_end_date} />
            <DateRow label="עלייה לסביבה"  value={sprint.qa_date} />
          </div>
          {sprintDays !== null && (
            <div className="flex items-center gap-5 mt-3 pt-3 border-t border-gray-100">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-500">ימי פיתוח:</span>
                <span className="text-sm font-bold text-gray-800 tabular-nums">{sprintDays}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-500">נותרים:</span>
                <span className={`text-sm font-bold tabular-nums ${
                  remainingDays === 0 ? 'text-red-500'
                  : remainingDays !== null && remainingDays <= 2 ? 'text-orange-500'
                  : 'text-blue-600'
                }`}>
                  {remainingDays ?? 0}
                </span>
              </div>
            </div>
          )}
          {!sprint.start_date && !sprint.code_freeze_date && (
            <p className="text-xs text-amber-600 mt-1">תאריכים לא הוגדרו — פתח הגדרות ספרינט להוספה</p>
          )}
        </div>

        {/* Developer groups */}
        <div className="flex-1 overflow-y-auto min-h-0 px-4 py-3 flex flex-col gap-3">
          {tasks.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-8">אין משימות בספרינט זה</p>
          )}

          {groups.map(group => {
            const isOpen = !collapsed[group.devId];
            const groupAvg = group.tasks.length
              ? Math.round(group.tasks.reduce((s, t) => s + (localProgress[`${t.id}:${group.devId}`] ?? 0), 0) / group.tasks.length)
              : 0;
            return (
              <div key={group.devId} className="border border-gray-200 rounded-xl overflow-hidden">
                {/* Dev header */}
                <button
                  onClick={() => setCollapsed(prev => ({ ...prev, [group.devId]: !prev[group.devId] }))}
                  className="w-full flex items-center gap-3 px-4 py-2.5 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">
                    {group.devName[0]}
                  </div>
                  <span className="font-semibold text-gray-800 flex-1 text-right">{group.devName}</span>
                  <span className="text-xs text-gray-400 tabular-nums">{group.tasks.length} משימות</span>
                  <div className="flex items-center gap-1.5">
                    <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${progressColor(groupAvg)}`} style={{ width: `${groupAvg}%` }} />
                    </div>
                    <span className="text-xs text-gray-500 w-8 text-left tabular-nums">{groupAvg}%</span>
                  </div>
                  {isOpen ? <ChevronUp size={14} className="text-gray-400 shrink-0" /> : <ChevronDown size={14} className="text-gray-400 shrink-0" />}
                </button>

                {/* Task list */}
                {isOpen && (
                  <div className="divide-y divide-gray-50">
                    {group.tasks.map(task => {
                      const p = localProgress[`${task.id}:${group.devId}`] ?? 0;
                      const effort = task.backend_dev_id === group.devId
                        ? (task.backend_remaining ?? task.backend_effort)
                        : task.frontend_dev_id === group.devId
                          ? (task.frontend_remaining ?? task.frontend_effort)
                          : null;
                      return (
                        <div key={task.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50/40 transition-colors">
                          {/* Task title */}
                          <button
                            onClick={() => openTask(task.id, onRefresh)}
                            className="flex items-center gap-1.5 min-w-0 flex-1 text-right"
                          >
                            <span className="text-xs text-gray-400 shrink-0">#{task.id}</span>
                            <span className="text-sm text-gray-800 hover:text-blue-600 truncate">{task.title}</span>
                            {effort != null && (
                              <span className="text-xs text-blue-500 font-medium shrink-0">{effort}ש׳</span>
                            )}
                            {effort == null && (
                              <span className="text-xs text-red-400 font-medium shrink-0">—ש׳</span>
                            )}
                          </button>

                          {/* Progress controls */}
                          <div className="flex items-center gap-2 shrink-0 w-48">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={p}
                              onChange={e => patchProgress(task, group.devId, Number(e.target.value))}
                              className="flex-1 accent-blue-500 h-1.5"
                            />
                            <span className={`text-xs font-bold w-9 text-left tabular-nums ${
                              p === 100 ? 'text-green-600' : p >= 50 ? 'text-blue-600' : 'text-gray-500'
                            }`}>
                              {p}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Unassigned tasks */}
          {unassigned.length > 0 && (
            <div className="border border-dashed border-gray-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-gray-50 text-sm font-semibold text-gray-500">
                ללא מפתח ({unassigned.length})
              </div>
              <div className="divide-y divide-gray-50">
                {unassigned.map(task => {
                  const p = localProgress[`${task.id}:0`] ?? 0;
                  return (
                    <div key={task.id} className="flex items-center gap-3 px-4 py-2.5">
                      <button
                        onClick={() => openTask(task.id, onRefresh)}
                        className="flex items-center gap-1.5 min-w-0 flex-1 text-right"
                      >
                        <span className="text-xs text-gray-400 shrink-0">#{task.id}</span>
                        <span className="text-sm text-gray-800 hover:text-blue-600 truncate">{task.title}</span>
                      </button>
                      <div className="flex items-center gap-2 shrink-0 w-48">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={p}
                          onChange={e => patchProgress(task, 0, Number(e.target.value))}
                          className="flex-1 accent-blue-500 h-1.5"
                        />
                        <span className={`text-xs font-bold w-9 text-left tabular-nums ${
                          p === 100 ? 'text-green-600' : p >= 50 ? 'text-blue-600' : 'text-gray-500'
                        }`}>
                          {p}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
