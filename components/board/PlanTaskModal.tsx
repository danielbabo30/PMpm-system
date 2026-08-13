'use client';

import { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { Task, TaskStatus } from '@/lib/types';

const TEAM_LABELS: Record<string, string> = {
  Specification: 'אפיון',
  Design:        'UIX',
  Development:   'פיתוח (נוכחי)',
};

const FILTERABLE_TEAMS = ['Specification', 'Design', 'Development'] as const;

interface Props {
  sprintStatus: TaskStatus;
  sprintLabel: string;
  onClose: () => void;
  onPlanned: () => void;
}

export default function PlanTaskModal({ sprintStatus, sprintLabel, onClose, onPlanned }: Props) {
  const [allTasks, setAllTasks]     = useState<Task[]>([]);
  const [loading, setLoading]       = useState(true);
  const [query, setQuery]           = useState('');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [saving, setSaving]         = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Whether current-sprint Dev tasks should be offered (only for future sprint targets)
  const includeCurrent = sprintStatus !== 'Current Sprint';

  useEffect(() => {
    const load = async () => {
      const fetches: Promise<Response>[] = [
        fetch('/api/tasks?team=Specification'),
        fetch('/api/tasks?team=Design'),
      ];
      if (includeCurrent) fetches.push(fetch('/api/tasks?team=Development'));

      const results = await Promise.all(fetches);
      const [spec, design, dev] = await Promise.all(results.map(r => r.ok ? r.json() : []));

      const specDesign: Task[] = [...spec, ...design].filter((t: Task) => !t.sprint_plan);
      const currentDev: Task[] = includeCurrent
        ? (dev ?? []).filter((t: Task) => t.status === 'Current Sprint')
        : [];

      setAllTasks([...specDesign, ...currentDev]);
      setLoading(false);
    };
    load();
    setTimeout(() => searchRef.current?.focus(), 50);
  }, [includeCurrent]);

  const filtered = allTasks.filter(t => {
    if (teamFilter !== 'all' && t.responsible_team !== teamFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return t.title.toLowerCase().includes(q) || t.id.includes(q);
    }
    return true;
  });

  const planTask = async (task: Task) => {
    setSaving(task.id);
    // Dev tasks: move by status directly. Non-Dev: set sprint_plan for pre-planning.
    const patch = task.responsible_team === 'Development'
      ? { status: sprintStatus }
      : { sprint_plan: sprintStatus };
    await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    setSaving(null);
    onPlanned();
    onClose();
  };

  const visibleTeams = includeCurrent ? FILTERABLE_TEAMS : (['Specification', 'Design'] as const);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden"
        dir="rtl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b bg-gray-50 rounded-t-2xl flex-shrink-0">
          <div>
            <h2 className="text-base font-bold text-gray-800">תכנן משימה לספרינט</h2>
            <p className="text-xs text-gray-400 mt-0.5">{sprintLabel}</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100">
            <X size={16} />
          </button>
        </div>

        {/* Search + filters */}
        <div className="px-4 py-3 border-b flex-shrink-0 flex flex-col gap-2">
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="חיפוש לפי כותרת או מספר..."
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
          <div className="flex gap-1.5 flex-wrap">
            <button
              onClick={() => setTeamFilter('all')}
              className={`text-xs px-3 py-1 rounded-full font-medium transition-colors ${teamFilter === 'all' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
            >
              הכל
            </button>
            {visibleTeams.map(team => (
              <button
                key={team}
                onClick={() => setTeamFilter(team)}
                className={`text-xs px-3 py-1 rounded-full font-medium transition-colors ${teamFilter === team ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                {TEAM_LABELS[team]}
              </button>
            ))}
          </div>
        </div>

        {/* Task list */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-gray-400 text-sm">טוען...</div>
          ) : filtered.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-gray-400 text-sm">לא נמצאו משימות</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {filtered.map(task => (
                <button
                  key={task.id}
                  onClick={() => planTask(task)}
                  disabled={saving === task.id}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-blue-50 transition-colors text-right disabled:opacity-50"
                >
                  <span className="text-xs text-gray-400 font-mono shrink-0">#{task.id}</span>
                  <span className="flex-1 text-sm text-gray-800 text-right">{task.title}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 shrink-0">
                    {TEAM_LABELS[task.responsible_team] ?? task.responsible_team}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
