'use client';

import { useState, useEffect, useCallback } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { useTaskModal } from '@/lib/taskModalContext';
import ManagementTaskCard from './ManagementTaskCard';
import type { Task, TaskStatus } from '@/lib/types';
import { TEAM_LABELS } from '@/lib/constants';

const COLUMNS: { status: TaskStatus; label: string; accent: string }[] = [
  { status: 'Mgmt New',            label: 'חדש',          accent: 'border-t-indigo-400' },
  { status: 'Mgmt Awaiting Client',label: 'ממתין ללקוח',  accent: 'border-t-amber-400'  },
  { status: 'Mgmt Approved',       label: 'מאושר',         accent: 'border-t-green-400'  },
];

export default function ManagementBoardPage() {
  const { openTask } = useTaskModal();
  const [tasks,   setTasks]   = useState<Task[]>([]);
  const [frozen,  setFrozen]  = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [res, frozenRes] = await Promise.all([
      fetch('/api/tasks?team=Management'),
      fetch('/api/tasks?frozen=1'),
    ]);
    const data = await res.json();
    const frozenData = await frozenRes.json();
    setTasks(Array.isArray(data) ? data.filter((t: Task) => !t.is_frozen) : []);
    setFrozen(Array.isArray(frozenData) ? frozenData : []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const createAndOpen = async (status: TaskStatus) => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '', draft: true, responsible_team: 'Management', status: status || 'Mgmt New', priority: 'Medium' }),
    });
    if (!res.ok) return;
    const data = await res.json();
    openTask(String(data.id), load);
  };

  const columnTasks = (status: TaskStatus) =>
    tasks.filter(t => t.status === status).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="flex flex-col h-full" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-white flex-shrink-0">
        <div>
          <h1 className="text-xl font-bold text-gray-800">לוח ניהול</h1>
          <p className="text-sm text-gray-500 mt-0.5">{tasks.length} משימות</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
            <RefreshCw size={16} />
          </button>
          <button
            onClick={() => createAndOpen('Mgmt New')}
            className="flex items-center gap-2 bg-indigo-500 text-white text-sm px-4 py-2 rounded-lg hover:bg-indigo-600"
          >
            <Plus size={16} /> משימה חדשה
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-400">טוען...</div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4 px-4 pt-4 flex-1">
          {COLUMNS.map(({ status, label, accent }) => {
            const colTasks = columnTasks(status);
            return (
              <div key={status} className="flex flex-col min-w-[280px] w-72 flex-shrink-0">
                {/* Column header */}
                <div className={`flex items-center justify-between px-3 py-2.5 bg-white rounded-t-xl border border-b-0 border-gray-200 border-t-2 ${accent}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-gray-700">{label}</span>
                    {colTasks.length > 0 && (
                      <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full font-medium">
                        {colTasks.length}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => createAndOpen(status)}
                    className="p-0.5 text-gray-300 hover:text-gray-500 hover:bg-gray-100 rounded transition-colors"
                  >
                    <Plus size={15} />
                  </button>
                </div>

                {/* Tasks */}
                <div className="min-h-[80px] max-h-[50vh] overflow-y-auto flex flex-col gap-2 p-2 rounded-b-xl border border-t-0 border-gray-200 bg-white">
                  {colTasks.map(task => (
                    <ManagementTaskCard
                      key={task.id}
                      task={task}
                      onClick={() => openTask(task.id, load)}
                      onTransferred={load}
                    />
                  ))}
                  {colTasks.length === 0 && (
                    <div className="flex-1 flex items-center justify-center text-xs text-gray-300 py-6 select-none">ריק</div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Frozen tasks from all teams */}
          <div className="flex flex-col min-w-[280px] w-72 flex-shrink-0">
            <div className="flex items-center gap-2 px-3 py-2.5 bg-white rounded-t-xl border border-b-0 border-gray-200 border-t-2 border-t-blue-400">
              <span className="text-sm font-semibold text-gray-700">❄ מוקפאות</span>
              {frozen.length > 0 && (
                <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full font-medium">
                  {frozen.length}
                </span>
              )}
            </div>
            <div className="min-h-[80px] max-h-[50vh] overflow-y-auto flex flex-col gap-2 p-2 rounded-b-xl border border-t-0 border-gray-200 bg-white">
              {frozen.map(task => (
                <button
                  key={task.id}
                  onClick={() => openTask(task.id, load)}
                  className="text-right rounded-lg border border-gray-100 border-l-[3px] border-l-blue-300 bg-blue-50/30 px-3 py-2 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs text-gray-400">#{task.id}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                      {TEAM_LABELS[task.responsible_team] ?? task.responsible_team}
                    </span>
                  </div>
                  <p className="text-sm text-gray-800 leading-snug">{task.title}</p>
                </button>
              ))}
              {frozen.length === 0 && (
                <div className="flex-1 flex items-center justify-center text-xs text-gray-300 py-6 select-none">ריק</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
