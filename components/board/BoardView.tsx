'use client';

import { useState, useCallback, useRef } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import Column from './Column';
import TaskCard from './TaskCard';
import { useTaskModal } from '@/lib/taskModalContext';
import type { Task, Team, TaskStatus } from '@/lib/types';

const COLUMN_ACCENT: Partial<Record<TaskStatus, string>> = {};

const PRIORITY_RANK: Record<string, number> = { Urgent: 4, High: 3, Medium: 2, Low: 1 };

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    // 100% complete and frozen tasks sink to the bottom (100% first, then frozen)
    const aBottom = (a.progress ?? 0) >= 100 || !!a.is_frozen;
    const bBottom = (b.progress ?? 0) >= 100 || !!b.is_frozen;
    if (aBottom !== bBottom) return aBottom ? 1 : -1;
    if (!!a.is_frozen !== !!b.is_frozen) return a.is_frozen ? 1 : -1;
    if (b.flag !== a.flag) return b.flag - a.flag;
    const pa = PRIORITY_RANK[a.priority] ?? 0;
    const pb = PRIORITY_RANK[b.priority] ?? 0;
    if (pb !== pa) return pb - pa;
    return a.sort_order - b.sort_order;
  });
}

interface BoardViewProps {
  columns: TaskStatus[];
  tasks: Task[];
  team?: Team;
  onRefresh: () => void;
  showTeam?: boolean;
  onTransfer?: (taskId: string, toTeam: Team, toStatus: TaskStatus) => void;
  columnAccentOverride?: Partial<Record<TaskStatus, string>>;
  columnDownload?: Partial<Record<TaskStatus, () => void>>;
  columnAzureExport?: Partial<Record<TaskStatus, () => void>>;
  columnLabels?: Partial<Record<TaskStatus, string>>;
  leadingColumns?: React.ReactNode;
  columnPlanTask?: Partial<Record<TaskStatus, () => void>>;
  includePlanned?: boolean;
  onUnplanTask?: (taskId: string) => void;
  showEffortEdit?: boolean;
  onEffortSaved?: () => void;
  showCopyLink?: boolean;
}

const SPRINT_COLS = new Set<TaskStatus>(['Current Sprint', 'Next Sprint', 'Sprint After Next']);

export default function BoardView({ columns, tasks, team, onRefresh, showTeam, onTransfer, columnAccentOverride, columnDownload, columnAzureExport, columnLabels, leadingColumns, columnPlanTask, includePlanned, onUnplanTask, showEffortEdit, onEffortSaved, showCopyLink }: BoardViewProps) {
  const { openTask } = useTaskModal();
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [error, setError] = useState('');

  const createAndOpen = async (status: TaskStatus) => {
    if (!team) return;
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '', draft: true, responsible_team: team, status, priority: 'Medium' }),
    });
    if (!res.ok) return;
    const data = await res.json();
    openTask(String(data.id), onRefresh);
  };

  // Track the last task we hovered over — needed because dnd-kit's final `over`
  // sometimes resolves to the column background (not a task) due to sort animations.
  const lastOverTaskId = useRef<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const tasksByColumn = useCallback(
    (status: TaskStatus) => {
      // Multi-sprint tasks: identical mirror cards in the following sprint columns
      const SPR = ['Current Sprint', 'Next Sprint', 'Sprint After Next'] as TaskStatus[];
      const col = SPR.indexOf(status);
      const mirrors: Task[] = col <= 0 ? [] : tasks.flatMap(t => {
        const span = Math.floor(Number(t.sprint_span ?? 1));
        if (span < 2) return [];
        const home = t.responsible_team !== 'Development' && t.sprint_plan ? t.sprint_plan : t.status;
        const k = col - SPR.indexOf(home as TaskStatus);
        if (SPR.indexOf(home as TaskStatus) < 0 || k < 1 || k >= span) return [];
        return [{ ...t, id: `${t.id}~m${k}`, mirror_of: t.id } as Task];
      });
      if (!includePlanned) {
        return [...sortTasks(tasks.filter(t => t.status === status)), ...mirrors];
      }
      // Show all tasks by status, then append non-Dev tasks planned into this sprint
      const byStatus = sortTasks(tasks.filter(t => t.status === status));
      const shown = new Set(byStatus.map(t => t.id));
      const planned = tasks.filter(t =>
        t.sprint_plan === status &&
        t.responsible_team !== 'Development' &&
        !shown.has(t.id),
      );
      return [...byStatus, ...planned, ...mirrors];
    },
    [tasks, includePlanned],
  );

  const handleDragOver = (event: DragOverEvent) => {
    const overId = event.over?.id as string | undefined;
    if (overId && tasks.some((t) => t.id === overId)) {
      lastOverTaskId.current = overId;
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!active) return;

    const draggedTask = tasks.find((t) => t.id === active.id);
    if (!draggedTask) return;

    // Resolve the drop target: prefer the direct `over`, fall back to last known task hover
    const overId = over?.id as string | undefined;
    const overIsTask = !!overId && tasks.some((t) => t.id === overId);
    const resolvedOverId = overIsTask ? overId : (lastOverTaskId.current ?? null);

    lastOverTaskId.current = null; // reset for next drag

    if (!resolvedOverId || resolvedOverId === String(active.id)) return;

    const overTask = tasks.find((t) => t.id === resolvedOverId);

    // For planned non-Dev tasks the visual column is sprint_plan, not status
    const visualColumn = (t: Task): TaskStatus =>
      (t.sprint_plan && t.responsible_team !== 'Development')
        ? t.sprint_plan as TaskStatus
        : t.status;

    const targetStatus: TaskStatus = overTask
      ? visualColumn(overTask)
      : (overId as TaskStatus);

    setError('');

    const isPlanned = !!draggedTask.sprint_plan && draggedTask.responsible_team !== 'Development';
    const sourceColumn = visualColumn(draggedTask);

    if (sourceColumn !== targetStatus) {
      // ── Move to a different column ──────────────────────────────────────
      // Planned non-Dev tasks: update sprint_plan, not status
      const patch = isPlanned ? { sprint_plan: targetStatus } : { status: targetStatus };
      const res = await fetch(`/api/tasks/${draggedTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || 'שגיאה בהזזת משימה');
      }
      onRefresh();
      return;
    }

    // ── Reorder within the same column ───────────────────────────────────
    if (!overTask) return;

    const columnTasks = tasks
      .filter((t) => t.status === targetStatus)
      .sort((a, b) => a.sort_order - b.sort_order);

    const activeIndex = columnTasks.findIndex((t) => t.id === String(active.id));
    const overIndex   = columnTasks.findIndex((t) => t.id === resolvedOverId);

    if (activeIndex === -1 || overIndex === -1 || activeIndex === overIndex) return;

    const reordered = arrayMove(columnTasks, activeIndex, overIndex);

    await Promise.all(
      reordered.map((t, i) =>
        fetch(`/api/tasks/${t.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sort_order: i }),
        }),
      ),
    );

    onRefresh();
  };

  return (
    <>
      {error && (
        <div className="bg-red-50 text-red-600 text-sm px-4 py-2 rounded-lg mx-4 mb-2">
          {error}
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={(e) => {
          lastOverTaskId.current = null;
          setActiveTask(tasks.find((t) => t.id === e.active.id) || null);
        }}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4 px-4 min-h-0 flex-1">
          {leadingColumns}
          {columns.map((status) => (
            <Column
              key={status}
              status={status}
              tasks={tasksByColumn(status)}
              onTaskClick={(id) => openTask(id, onRefresh)}
              showTeam={showTeam}
              showPlanned={!!includePlanned}
              onUnplanTask={onUnplanTask}
              accentClass={columnAccentOverride?.[status] ?? COLUMN_ACCENT[status]}
              onTransfer={onTransfer}
              onDownload={columnDownload?.[status]}
              onAzureExport={columnAzureExport?.[status]}
              onPlanTask={columnPlanTask?.[status]}
              onAddTask={() => createAndOpen(status)}
              showEffortEdit={showEffortEdit && SPRINT_COLS.has(status)}
              onEffortSaved={onEffortSaved}
              showCopyLink={showCopyLink}
              customLabel={columnLabels?.[status]}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask && (
            <div className="rotate-2 scale-105">
              <TaskCard task={activeTask} onClick={() => {}} showTeam={showTeam} />
            </div>
          )}
        </DragOverlay>
      </DndContext>

    </>
  );
}
