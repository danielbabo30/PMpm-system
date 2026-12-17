'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import BoardView from './BoardView';
import PlanTaskModal from './PlanTaskModal';
import AzureCsvModal from './AzureCsvModal';
import { BOARD_COLUMNS, TEAM_LABELS } from '@/lib/constants';
import type { Task, Team, TaskStatus, Sprint } from '@/lib/types';
import { Plus, RefreshCw } from 'lucide-react';
import { useTaskModal } from '@/lib/taskModalContext';
import { exportSprintToExcel } from '@/lib/sprintExcel';

import { sprintTitle } from '@/lib/sprintLabel';
const SPRINT_STATUSES: TaskStatus[] = ['Current Sprint', 'Next Sprint', 'Sprint After Next'];

interface BoardPageProps {
  team: Team | 'Master';
}

function BoardPageInner({ team }: BoardPageProps) {
  const { openTask } = useTaskModal();
  const [tasks,          setTasks]          = useState<Task[]>([]);
  const [sprints,        setSprints]        = useState<Sprint[]>([]);
  const [loading,        setLoading]        = useState(true);
  const [planningFor,    setPlanningFor]    = useState<{ status: string; label: string } | null>(null);
  const [azureExportFor, setAzureExportFor] = useState<{ status: string; sprintName: string } | null>(null);

  const load = useCallback(async () => {
    const url = team === 'Master' ? '/api/tasks' : `/api/tasks?team=${team}`;
    const [tasksRes, sprintsRes] = await Promise.all([fetch(url), fetch('/api/sprints')]);
    const tasksData   = await tasksRes.json();
    const sprintsData = await sprintsRes.json();
    setTasks(Array.isArray(tasksData)   ? tasksData   : []);
    setSprints(Array.isArray(sprintsData) ? sprintsData : []);
    setLoading(false);
  }, [team]);

  useEffect(() => { load(); }, [load]);

  const sprintByOrder = (order: number) => sprints.find(s => s.sprint_order === order) ?? null;
  const currentSprint = sprintByOrder(0);
  const nextSprint    = sprintByOrder(1);
  const afterSprint   = sprintByOrder(2);

  const columns = BOARD_COLUMNS[team] as TaskStatus[];
  const hasSprintCols = columns.some(c => SPRINT_STATUSES.includes(c));

  const sprintLabel = (status: TaskStatus): string => {
    if (status === 'Current Sprint') return sprintTitle(currentSprint, 'ספרינט נוכחי');
    if (status === 'Next Sprint')    return sprintTitle(nextSprint, 'ספרינט הבא');
    return sprintTitle(afterSprint, 'ספרינט הבא הבא');
  };

  const sprintObj = (status: TaskStatus): Sprint | null => {
    if (status === 'Current Sprint') return currentSprint;
    if (status === 'Next Sprint')    return nextSprint;
    return afterSprint;
  };

  const planHandlers = hasSprintCols
    ? Object.fromEntries(
        SPRINT_STATUSES.map(s => [s, () => setPlanningFor({ status: s, label: sprintLabel(s) })])
      ) as Partial<Record<TaskStatus, () => void>>
    : undefined;

  const downloadHandlers = hasSprintCols
    ? Object.fromEntries(
        SPRINT_STATUSES.map(s => [s, () => exportSprintToExcel(tasks, s, sprintLabel(s), sprintObj(s))])
      ) as Partial<Record<TaskStatus, () => void>>
    : undefined;

  const azureHandlers = hasSprintCols
    ? ({
        'Next Sprint':       () => setAzureExportFor({ status: 'Next Sprint',       sprintName: sprintLabel('Next Sprint') }),
        'Sprint After Next': () => setAzureExportFor({ status: 'Sprint After Next', sprintName: sprintLabel('Sprint After Next') }),
      } as Partial<Record<TaskStatus, () => void>>)
    : undefined;

  const handleUnplanTask = async (taskId: string) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, sprint_plan: null } : t));
    await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sprint_plan: null }),
    });
    load();
  };

  const createAndOpen = async () => {
    const defaultStatus = (BOARD_COLUMNS[team as Team] as TaskStatus[])[0];
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '', draft: true, responsible_team: team, status: defaultStatus, priority: 'Medium' }),
    });
    if (!res.ok) return;
    const data = await res.json();
    openTask(String(data.id), load);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden" dir="rtl">
      {/* Page header */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-white flex-shrink-0">
        <div>
          <h1 className="text-xl font-bold text-gray-800">
            {team === 'Master' ? 'תצוגה כללית' : `לוח ${TEAM_LABELS[team as Team]}`}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">{tasks.length} משימות</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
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
        <div className="flex-1 flex items-center justify-center text-gray-400">טוען...</div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <div className="pt-4 overflow-x-auto">
            <BoardView
              columns={columns}
              tasks={tasks}
              team={team === 'Master' ? undefined : (team as Team)}
              onRefresh={load}
              showTeam={team === 'Master'}
              columnPlanTask={planHandlers}
              columnDownload={downloadHandlers}
              columnAzureExport={azureHandlers}
              includePlanned={hasSprintCols}
              onUnplanTask={hasSprintCols ? handleUnplanTask : undefined}
              showEffortEdit={hasSprintCols}
              onEffortSaved={hasSprintCols ? load : undefined}
            />
          </div>
        </div>
      )}

      {planningFor && (
        <PlanTaskModal
          sprintStatus={planningFor.status as TaskStatus}
          sprintLabel={planningFor.label}
          onClose={() => setPlanningFor(null)}
          onPlanned={load}
        />
      )}

      {azureExportFor && (
        <AzureCsvModal
          tasks={tasks.filter(t =>
            t.status === azureExportFor.status ||
            (t.sprint_plan === azureExportFor.status && t.responsible_team !== 'Development')
          )}
          sprintName={azureExportFor.sprintName}
          onClose={() => setAzureExportFor(null)}
        />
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
