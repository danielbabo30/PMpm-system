'use client';

import { useState, useEffect, useCallback } from 'react';
import BoardView from './BoardView';
import PlanTaskModal from './PlanTaskModal';
import AzureCsvModal from './AzureCsvModal';
import { BOARD_COLUMNS, TEAM_LABELS } from '@/lib/constants';
import type { Task, Team, TaskStatus } from '@/lib/types';
import { RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { exportSprintToExcel } from '@/lib/sprintExcel';
import type { Sprint } from '@/lib/types';

import { sprintTitle } from '@/lib/sprintLabel';
// Display order
const DISPLAY_TEAMS: Team[] = ['Design', 'Specification', 'Development']; // QA section removed — to be rebuilt

// Header background per team — pastel, applies only to the title row
const TEAM_HEADER_BG: Record<Team, string> = {
  Specification: 'bg-violet-50  hover:bg-violet-100 border-violet-200 text-violet-800',
  Design:        'bg-pink-50    hover:bg-pink-100   border-pink-200   text-pink-800',
  Development:   'bg-teal-50    hover:bg-teal-100   border-teal-200   text-teal-800',
  QA:            'bg-amber-50   hover:bg-amber-100  border-amber-200  text-amber-800',
};

const TEAM_COUNT_BG: Record<Team, string> = {
  Specification: 'bg-violet-100 text-violet-600',
  Design:        'bg-pink-100   text-pink-600',
  Development:   'bg-teal-100   text-teal-700',
  QA:            'bg-amber-100  text-amber-700',
};

const SPRINT_STATUSES: TaskStatus[] = ['Current Sprint', 'Next Sprint', 'Sprint After Next'];

export default function MasterView() {
  const [allTasks,     setAllTasks]     = useState<Task[]>([]);
  const [sprints,      setSprints]      = useState<Sprint[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [transferError,setTransferError]= useState('');
  const [planningFor,  setPlanningFor]  = useState<{ status: string; label: string } | null>(null);
  const [azureExportFor, setAzureExportFor] = useState<{ status: string; sprintName: string } | null>(null);
  // All sections expanded by default
  const [expanded, setExpanded] = useState<Record<Team, boolean>>({
    Specification: true,
    Design:        true,
    Development:   true,
    QA:            true,
  });

  const load = useCallback(async () => {
    try {
      const [tasksRes, sprintsRes] = await Promise.all([
        fetch('/api/tasks'),
        fetch('/api/sprints'),
      ]);
      if (!tasksRes.ok) throw new Error(`HTTP ${tasksRes.status}`);
      const data: Task[] = await tasksRes.json();
      setAllTasks(data.filter(t => !t.is_frozen));
      if (sprintsRes.ok) setSprints(await sprintsRes.json());
    } catch (e) {
      console.error('load tasks error', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleTransfer = useCallback(async (taskId: string, toTeam: Team, toStatus: TaskStatus) => {
    setTransferError('');
    const res = await fetch(`/api/tasks/${taskId}/transfer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toTeam, toStatus }),
    });
    if (!res.ok) {
      const d = await res.json();
      setTransferError(d.error || 'שגיאה בהעברה');
    }
    load();
  }, [load]);

  const toggle = (team: Team) =>
    setExpanded(prev => ({ ...prev, [team]: !prev[team] }));

  const sprintByOrder = (order: number) => sprints.find(s => s.sprint_order === order) ?? null;
  const currentSprint = sprintByOrder(0);
  const nextSprint    = sprintByOrder(1);
  const afterSprint   = sprintByOrder(2);

  const sprintLabel = (status: TaskStatus): string => {
    if (status === 'Current Sprint') return sprintTitle(currentSprint, 'ספרינט נוכחי');
    if (status === 'Next Sprint')    return sprintTitle(nextSprint, 'ספרינט הבא');
    return sprintTitle(afterSprint, 'ספרינט הבא הבא');
  };

  const sprintObj = (status: TaskStatus) => {
    if (status === 'Current Sprint') return currentSprint;
    if (status === 'Next Sprint')    return nextSprint;
    return afterSprint;
  };

  // For Development: include own tasks + non-Dev tasks planned into sprint columns
  const tasksByTeam = (team: Team) => {
    if (team !== 'Development') return allTasks.filter(t => t.responsible_team === team);
    return allTasks.filter(t =>
      t.responsible_team === 'Development' ||
      (t.sprint_plan != null && SPRINT_STATUSES.includes(t.sprint_plan as TaskStatus))
    );
  };

  const handleUnplanTask = async (taskId: string) => {
    setAllTasks(prev => prev.map(t => t.id === taskId ? { ...t, sprint_plan: null } : t));
    await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sprint_plan: null }),
    });
    load();
  };

  const sprintDownloads = {
    'Current Sprint':    () => exportSprintToExcel(allTasks, 'Current Sprint',    sprintLabel('Current Sprint'),    currentSprint),
    'Next Sprint':       () => exportSprintToExcel(allTasks, 'Next Sprint',       sprintLabel('Next Sprint'),       nextSprint),
    'Sprint After Next': () => exportSprintToExcel(allTasks, 'Sprint After Next', sprintLabel('Sprint After Next'), afterSprint),
  } as const;

  const planHandlers = Object.fromEntries(
    SPRINT_STATUSES.map(s => [s, () => setPlanningFor({ status: s, label: sprintLabel(s) })])
  ) as Partial<Record<TaskStatus, () => void>>;

  const azureHandlers: Partial<Record<TaskStatus, () => void>> = {
    'Next Sprint':       () => setAzureExportFor({ status: 'Next Sprint',       sprintName: sprintLabel('Next Sprint') }),
    'Sprint After Next': () => setAzureExportFor({ status: 'Sprint After Next', sprintName: sprintLabel('Sprint After Next') }),
  };

  // Dynamic column labels with sprint numbers
  const sprintColumnLabels: Partial<Record<TaskStatus, string>> = {};
  ([['Current Sprint', currentSprint], ['Next Sprint', nextSprint], ['Sprint After Next', afterSprint]] as const).forEach(([status, sprint]) => {
    const base = status === 'Current Sprint' ? 'ספרינט נוכחי' : status === 'Next Sprint' ? 'ספרינט הבא' : 'ספרינט הבא הבא';
    (sprintColumnLabels as Record<string, string>)[status] = sprintTitle(sprint, base);
  });

  return (
    <div className="flex flex-col h-full" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-white flex-shrink-0">
        <div>
          <h1 className="text-xl font-bold text-gray-800">תצוגה כללית</h1>
          <p className="text-sm text-gray-500 mt-0.5">{allTasks.length} משימות סה&quot;כ</p>
        </div>
        <button
          onClick={load}
          className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {transferError && (
        <div className="bg-red-50 text-red-600 text-sm px-6 py-2 border-b flex-shrink-0">
          {transferError}
        </div>
      )}

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-400">טוען...</div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {DISPLAY_TEAMS.map(team => {
            const tasks   = tasksByTeam(team);
            const columns = BOARD_COLUMNS[team] as TaskStatus[];
            const isOpen  = expanded[team];

            return (
              <section
                key={team}
                className="rounded-2xl border border-gray-200 bg-white flex flex-col"
                style={isOpen ? { maxHeight: 'calc(100vh - 56px)' } : undefined}
              >
                {/* Clickable accordion header — coloured row only */}
                <button
                  onClick={() => toggle(team)}
                  className={`flex items-center gap-3 px-5 py-3 border-b w-full text-right transition-colors ${TEAM_HEADER_BG[team]} ${isOpen ? 'rounded-t-2xl' : 'rounded-2xl border-b-0'}`}
                >
                  <span className="text-sm font-bold flex-1">לוח {TEAM_LABELS[team]}</span>
                  {/* count pushed to the right */}
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full mr-auto ${TEAM_COUNT_BG[team]}`}>
                    {tasks.length} משימות
                  </span>
                  {isOpen
                    ? <ChevronUp  size={15} className="opacity-50 flex-shrink-0" />
                    : <ChevronDown size={15} className="opacity-50 flex-shrink-0" />}
                </button>

                {/* Collapsible body with internal scroll */}
                {isOpen && (
                  <div className="flex-1 overflow-y-auto py-3 min-h-0">
                    <BoardView
                      columns={columns}
                      tasks={tasks}
                      team={team}
                      onRefresh={load}
                      showTeam={team === 'Development'}
                      onTransfer={handleTransfer}
                      columnDownload={team === 'Development' ? sprintDownloads : undefined}
                      columnAzureExport={team === 'Development' ? azureHandlers : undefined}
                      columnPlanTask={team === 'Development' ? planHandlers : undefined}
                      columnLabels={sprintColumnLabels}
                      includePlanned={team === 'Development'}
                      onUnplanTask={team === 'Development' ? handleUnplanTask : undefined}
                      showEffortEdit={team === 'Development'}
                      showCopyLink
                      onEffortSaved={team === 'Development' ? load : undefined}
                    />
                  </div>
                )}
              </section>
            );
          })}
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
          tasks={allTasks.filter(t =>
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
