'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import BoardView from './BoardView';
import { BOARD_COLUMNS, TEAM_LABELS } from '@/lib/constants';
import type { Task, Team, TaskStatus } from '@/lib/types';
import { Plus, RefreshCw } from 'lucide-react';
import { useTaskModal } from '@/lib/taskModalContext';

interface BoardPageProps {
  team: Team | 'Master';
}

function BoardPageInner({ team }: BoardPageProps) {
  const { openTask } = useTaskModal();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const url = team === 'Master' ? '/api/tasks' : `/api/tasks?team=${team}`;
    const res = await fetch(url);
    const data = await res.json();
    setTasks(data);
    setLoading(false);
  }, [team]);

  useEffect(() => { load(); }, [load]);

  const createAndOpen = async () => {
    const defaultStatus = (BOARD_COLUMNS[team as Team] as TaskStatus[])[0];
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'משימה חדשה', responsible_team: team, status: defaultStatus, priority: 'Medium' }),
    });
    if (!res.ok) return;
    const data = await res.json();
    openTask(String(data.id), load);
  };

  const columns = BOARD_COLUMNS[team] as TaskStatus[];

  return (
    <div className="flex flex-col h-full" dir="rtl">
      {/* Page header */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-white">
        <div>
          <h1 className="text-xl font-bold text-gray-800">
            {team === 'Master' ? 'תצוגה כללית' : `לוח ${TEAM_LABELS[team as Team]}`}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {tasks.length} משימות
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={load}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            <RefreshCw size={16} />
          </button>
          {team !== 'Master' && (
            <button
              onClick={createAndOpen}
              className="flex items-center gap-2 bg-blue-500 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-600"
            >
              <Plus size={16} />
              משימה חדשה
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-400">
          טוען...
        </div>
      ) : (
        <div className="flex-1 overflow-hidden flex flex-col pt-4">
          <BoardView
            columns={columns}
            tasks={tasks}
            team={team === 'Master' ? undefined : (team as Team)}
            onRefresh={load}
            showTeam={team === 'Master'}
          />
        </div>
      )}

    </div>
  );
}

export default function BoardPage({ team }: BoardPageProps) {
  return (
    <Suspense fallback={null}>
      <BoardPageInner team={team} />
    </Suspense>
  );
}
