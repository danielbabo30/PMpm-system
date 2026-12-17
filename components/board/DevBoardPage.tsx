'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import BoardView from './BoardView';
import WorkloadTable from './WorkloadTable';
import PastSprints from './PastSprints';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import SprintCloseWizard from './SprintCloseWizard';
import ClientReportModal from './ClientReportModal';
import { useTaskModal } from '@/lib/taskModalContext';
import { BOARD_COLUMNS } from '@/lib/constants';
import type { Task, TaskStatus, Sprint } from '@/lib/types';
import { Plus, RefreshCw, Flag } from 'lucide-react';
import PlanTaskModal from './PlanTaskModal';
import AzureCsvModal from './AzureCsvModal';
import { useCurrentUser } from '@/lib/userContext';
import { exportSprintToExcel } from '@/lib/sprintExcel';

import { sprintTitle } from '@/lib/sprintLabel';
const DEV_COLUMNS = BOARD_COLUMNS['Development'] as TaskStatus[];

function DevBoardInner() {
  const { user } = useCurrentUser();
  const { openTask } = useTaskModal();
  const router = useRouter();
  const [tasks,         setTasks]          = useState<Task[]>([]);
  const [sprints,        setSprints]        = useState<Sprint[]>([]);
  const [showPast,        setShowPast]       = useState(true);
  const [loading,        setLoading]        = useState(true);
  const [wizardOpen,     setWizardOpen]     = useState(false);
  const [summaryOpen,    setSummaryOpen]    = useState(false);
  const [planningFor,    setPlanningFor]    = useState<{ status: string; label: string } | null>(null);
  const [azureExportFor, setAzureExportFor] = useState<{ status: string; sprintName: string } | null>(null);

  const load = useCallback(async () => {
    const [tasksRes, sprintsRes] = await Promise.all([
      fetch('/api/tasks?team=Development'),
      fetch('/api/sprints'),
    ]);
    const tasksData = await tasksRes.json();
    const sprintsData = await sprintsRes.json();
    setTasks(Array.isArray(tasksData) ? tasksData : []);
    setSprints(Array.isArray(sprintsData) ? sprintsData : []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const currentSprint  = sprints.find(s => s.sprint_order === 0) ?? null;
  const nextSprint     = sprints.find(s => s.sprint_order === 1) ?? null;
  const afterSprint    = sprints.find(s => s.sprint_order === 2) ?? null;
  const currentTasks   = tasks.filter(t => t.status === 'Current Sprint');

  const columnLabels = {
    'Current Sprint':    sprintTitle(currentSprint, 'ספרינט נוכחי'),
    'Next Sprint':       sprintTitle(nextSprint, 'ספרינט הבא'),
    'Sprint After Next': sprintTitle(afterSprint, 'ספרינט הבא הבא'),
  } as const;

  const sprintDownloads = {
    'Current Sprint':    () => exportSprintToExcel(tasks, 'Current Sprint',    sprintTitle(currentSprint, 'ספרינט נוכחי'), currentSprint),
    'Next Sprint':       () => exportSprintToExcel(tasks, 'Next Sprint',       sprintTitle(nextSprint, 'ספרינט הבא'),   nextSprint),
    'Sprint After Next': () => exportSprintToExcel(tasks, 'Sprint After Next', sprintTitle(afterSprint, 'ספרינט הבא הבא'), afterSprint),
  } as const;

  const azureExportHandlers = {
    'Next Sprint':       () => setAzureExportFor({ status: 'Next Sprint',       sprintName: sprintTitle(nextSprint, 'ספרינט הבא') }),
    'Sprint After Next': () => setAzureExportFor({ status: 'Sprint After Next', sprintName: sprintTitle(afterSprint, 'ספרינט הבא הבא') }),
  } as const;

  const sprintPlanHandlers = {
    'Current Sprint':    () => setPlanningFor({ status: 'Current Sprint',    label: sprintTitle(currentSprint, 'ספרינט נוכחי') }),
    'Next Sprint':       () => setPlanningFor({ status: 'Next Sprint',       label: sprintTitle(nextSprint, 'ספרינט הבא') }),
    'Sprint After Next': () => setPlanningFor({ status: 'Sprint After Next', label: sprintTitle(afterSprint, 'ספרינט הבא הבא') }),
  } as const;

  const handleUnplanTask = async (taskId: string) => {
    // Optimistic update so the card disappears immediately
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, sprint_plan: null } : t));
    await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sprint_plan: null }),
    });
    load();
  };

  const createAndOpen = async () => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '', draft: true, responsible_team: 'Development', status: 'Awaiting Dev', priority: 'Medium' }),
    });
    if (!res.ok) return;
    const data = await res.json();
    openTask(String(data.id), load);
  };

  const handleWizardComplete = () => {
    setWizardOpen(false);
    setSummaryOpen(true); // show the closed sprint's summary screen
  };

  return (
    <div className="flex flex-col h-full overflow-hidden" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-white flex-shrink-0">
        <div>
          <h1 className="text-xl font-bold text-gray-800">מבט על</h1>
          <p className="text-sm text-gray-500 mt-0.5">{tasks.length} משימות</p>
        </div>
        <div className="flex gap-2 items-center">
          <button onClick={load} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
            <RefreshCw size={16} />
          </button>

          <button
            onClick={() => setShowPast(v => !v)}
            className="flex items-center gap-2 border border-gray-200 text-gray-700 bg-white hover:bg-gray-50 text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            {showPast ? 'הסתר ספרינטים קודמים' : 'הצג ספרינטים קודמים'}
          </button>

          <Link
            href="/dev/lead"
            className="flex items-center gap-2 border border-gray-200 text-gray-700 bg-white hover:bg-gray-50 text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            תצוגת מפתחים
          </Link>

          {/* End Sprint button — admin or ראש צוות פיתוח only */}
          {currentSprint && (user?.is_admin === 1 || !!user?.role?.includes('ראש צוות')) && (
            <button
              onClick={() => setWizardOpen(true)}
              className="flex items-center gap-2 border border-orange-300 text-orange-600 bg-orange-50 hover:bg-orange-100 text-sm font-medium px-4 py-2 rounded-lg transition-colors"
            >
              <Flag size={15} />
              סיום ספרינט
            </button>
          )}

          <button
            onClick={createAndOpen}
            className="flex items-center gap-2 bg-blue-500 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-600"
          >
            <Plus size={16} /> משימה חדשה
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-400">טוען...</div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <div className="pt-4 overflow-x-auto">
            <BoardView
              columns={DEV_COLUMNS}
              tasks={tasks}
              team="Development"
              onRefresh={load}
              showTeam={false}
              columnLabels={columnLabels}
              leadingColumns={<PastSprints show={showPast} />}
              columnDownload={sprintDownloads}
              columnAzureExport={azureExportHandlers}
              columnPlanTask={sprintPlanHandlers}
              includePlanned
              onUnplanTask={handleUnplanTask}
              showEffortEdit
              onEffortSaved={load}
            />
          </div>

          <WorkloadTable tasks={tasks} onRefresh={load} sprints={sprints} />
        </div>
      )}

      {planningFor && (
        <PlanTaskModal
          sprintStatus={planningFor.status as import('@/lib/types').TaskStatus}
          sprintLabel={planningFor.label}
          onClose={() => setPlanningFor(null)}
          onPlanned={load}
        />
      )}

      {wizardOpen && currentSprint && (
        <SprintCloseWizard
          sprint={currentSprint}
          tasks={currentTasks}
          onClose={() => setWizardOpen(false)}
          onComplete={handleWizardComplete}
        />
      )}

      {summaryOpen && (
        <ClientReportModal
          initialSprint="latest"
          onClose={() => { setSummaryOpen(false); router.push('/archive'); }}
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

export default function DevBoardPage() {
  return (
    <Suspense fallback={null}>
      <DevBoardInner />
    </Suspense>
  );
}
