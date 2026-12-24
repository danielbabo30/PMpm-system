'use client';

import { useState, useEffect, useCallback, useMemo, Suspense, createContext, useContext } from 'react';
import Link from 'next/link';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  pointerWithin,
  closestCenter,
} from '@dnd-kit/core';
import type { CollisionDetection, DragEndEvent, DragStartEvent, DragOverEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTaskModal } from '@/lib/taskModalContext';
import { useCurrentUser } from '@/lib/userContext';
import { sideProgress, taskSides, overallProgress } from '@/lib/progress';
import type { DevSide } from '@/lib/progress';
import type { Task, Sprint, TaskStatus, User } from '@/lib/types';
import PlanTaskModal from './PlanTaskModal';
import StageIcons from './StageIcons';
import QASummary from './QASummary';
import QAViewSwitch from './QAViewSwitch';
import WorkloadTable from './WorkloadTable';

import { sprintTitle } from '@/lib/sprintLabel';
const SPRINT_STATUSES: TaskStatus[] = ['Current Sprint', 'Next Sprint', 'Sprint After Next'];

const FE_ROLES = ['מפתח Fe', 'Fs', 'ראש צוות פיתוח'];
const BE_ROLES = ['מפתח Be', 'Fs', 'ראש צוות פיתוח'];

const PRIORITY_RANK: Record<string, number> = { Urgent: 4, High: 3, Medium: 2, Low: 1 };
const PRIORITY_LABEL: Record<string, string> = { Low: 'נמוך', Medium: 'בינוני', High: 'גבוה', Urgent: 'דחוף' };
const PRIORITY_TEXT: Record<string, string> = {
  Low: 'text-gray-400', Medium: 'text-blue-400', High: 'text-orange-400', Urgent: 'text-red-500',
};
const PRIORITY_BORDER: Record<string, string> = {
  Low: 'border-r-gray-200', Medium: 'border-r-blue-200', High: 'border-r-orange-300', Urgent: 'border-r-red-400',
};
const TEAM_HE: Record<string, string> = { Specification: 'אפיון', Design: 'UIX', QA: 'QA', Management: 'ניהול' };

interface ColumnDef {
  key: string;
  side: DevSide;
  devId: number | null;
  name: string;
  dual?: boolean; // developer who is both FE and BE: one column (in the FE group) holding all their tasks
}

type CardSide = DevSide | 'both';
interface ColItem { task: Task; side: CardSide }

/** 'developers' = the read-only screen for developers (no workload table, closure notes on cards). */
export const ViewModeContext = createContext<'lead' | 'developers' | 'qa'>('lead');

/** Called after a stage marker (tests/DEV/PP/P) is saved on a card, so summaries can refresh. */
export const StageSavedContext = createContext<((id: string, patch: Partial<Task>) => void) | null>(null);

export function sortForColumn(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    // manual order (set by dragging inside the column) wins over the automatic rules
    const la = a.lead_order, lb = b.lead_order;
    if (la != null && lb != null && la !== lb) return la - lb;
    if (la != null && lb == null) return -1;
    if (la == null && lb != null) return 1;
    if (!!a.is_frozen !== !!b.is_frozen) return a.is_frozen ? 1 : -1;
    if ((b.flag ?? 0) !== (a.flag ?? 0)) return (b.flag ?? 0) - (a.flag ?? 0);
    const pa = PRIORITY_RANK[a.priority] ?? 0;
    const pb = PRIORITY_RANK[b.priority] ?? 0;
    if (pb !== pa) return pb - pa;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });
}

function sideRemaining(t: Task, side: CardSide): number {
  if (side === 'both') return sideRemaining(t, 'backend') + sideRemaining(t, 'frontend');
  const v = side === 'backend'
    ? (t.backend_remaining ?? t.backend_effort)
    : (t.frontend_remaining ?? t.frontend_effort);
  return v ?? 0;
}

function fmtH(h: number): string {
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

// ── Card ───────────────────────────────────────────────────────────────────
export function CardView({
  task, side, onOpen, overlay = false, isDragging = false, innerRef, dragProps, style,
}: {
  task: Task;
  side: CardSide;
  onOpen?: () => void;
  overlay?: boolean;
  isDragging?: boolean;
  innerRef?: (el: HTMLElement | null) => void;
  dragProps?: Record<string, unknown>;
  style?: React.CSSProperties;
}) {
  const pct = side === 'both' ? overallProgress(task) : sideProgress(task, side);
  const effort = side === 'both'
    ? (task.backend_effort ?? 0) + (task.frontend_effort ?? 0)
    : side === 'backend' ? task.backend_effort : task.frontend_effort;
  const remaining = sideRemaining(task, side);
  const foreign = task.responsible_team !== 'Development';
  const viewMode = useContext(ViewModeContext);
  const devMode = viewMode === 'developers';
  const qaMode = viewMode === 'qa';
  const onStageSaved = useContext(StageSavedContext);

  return (
    <div
      ref={innerRef}
      style={style}
      {...dragProps}
      onClick={onOpen}
      data-testid={`lead-card-${side}-${task.id}`}
      className={`rounded-lg border border-gray-100 border-r-[3px] bg-white px-3 py-2 shadow-sm select-none touch-none
        ${PRIORITY_BORDER[task.priority] ?? 'border-r-gray-200'}
        ${foreign ? 'border-dashed !border-purple-300 bg-purple-50/40' : ''}
        ${overlay ? 'shadow-xl rotate-1 cursor-grabbing' : 'cursor-grab hover:shadow-md'}
        ${isDragging ? 'opacity-40' : ''}`}
    >
      <div className="flex items-center gap-1.5 mb-1">
        <span className="text-[11px] text-gray-300 font-mono">#{task.id}</span>
        <span className={`text-[11px] font-medium ${PRIORITY_TEXT[task.priority] ?? 'text-gray-400'}`}>
          {PRIORITY_LABEL[task.priority]}
        </span>
        {foreign && (
          <span className="text-[10px] text-purple-500">צוות {TEAM_HE[task.responsible_team] ?? task.responsible_team}</span>
        )}
        <span className="mr-auto flex items-center gap-1 text-xs leading-none">
          {task.flag > 0 && <span>{task.flag === 1 ? '🚩' : '🚩🚩'}</span>}
          {!!task.is_frozen && <span title="בהקפאה">❄</span>}
        </span>
      </div>
      <p className="text-sm font-medium text-gray-800 line-clamp-2 leading-snug">{task.title}</p>
      {devMode && !task.is_spec_locked && <p className="text-[11px] font-medium text-amber-600 mt-0.5">אפיון לא סגור</p>}
      {devMode && !task.is_design_locked && <p className="text-[11px] font-medium text-amber-600 mt-0.5">עיצוב לא סגור</p>}
      <StageIcons task={task} className="mt-1.5" large={qaMode} onSaved={onStageSaved ? (f, v) => onStageSaved(task.id, { [f]: v } as Partial<Task>) : undefined} />
      <div className="mt-1.5 flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${pct >= 100 ? 'bg-green-500' : 'bg-green-400'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-[11px] tabular-nums text-gray-500 w-8 text-left">{pct}%</span>
        <span className={`text-[11px] tabular-nums ${effort ? 'text-blue-500' : 'text-red-400'}`}>
          {effort ? `${fmtH(remaining ?? 0)}/${fmtH(effort)}h` : '—ש׳'}
        </span>
      </div>
    </div>
  );
}

function LeadCard({ task, side, col, colDisabled, onOpen }: {
  task: Task; side: CardSide; col: ColumnDef; colDisabled: boolean; onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `${col.key}:${task.id}`,
    data: {
      kind: 'card',
      task,
      taskId: task.id,
      side: (side === 'both' ? 'frontend' : side) as DevSide,
      colKey: col.key,
      colSide: col.dual ? 'any' : col.side,
      devId: col.devId,
    },
    disabled: { droppable: colDisabled },
  });
  return (
    <CardView
      task={task}
      side={side}
      onOpen={onOpen}
      isDragging={isDragging}
      innerRef={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      dragProps={{ ...attributes, ...listeners }}
    />
  );
}

// ── Column ─────────────────────────────────────────────────────────────────
function LeadColumn({
  col, tasks, activeSide, activeColKey, highlight, onOpen,
}: {
  col: ColumnDef; tasks: ColItem[]; activeSide: DevSide | null; activeColKey: string | null;
  highlight: boolean; onOpen: (id: string) => void;
}) {
  // blocked = wrong side (dimmed); the "no developer" column never accepts drops from other columns
  const disabled = !col.dual && activeSide !== null && activeSide !== col.side;
  const noDrop = col.devId === null;
  const { setNodeRef } = useDroppable({
    id: col.key,
    data: { kind: 'col', colKey: col.key, colSide: col.dual ? 'any' : col.side, devId: col.devId },
    disabled: disabled || noDrop,
  });
  const isOver = highlight && !disabled && !noDrop;
  const cardsDroppableOff = disabled || (noDrop && activeColKey !== col.key);

  const hours = tasks.reduce((s, i) => s + sideRemaining(i.task, i.side), 0);

  return (
    <div
      className={`flex flex-col w-60 min-w-[240px] flex-shrink-0 transition-opacity ${disabled ? 'opacity-40' : ''}`}
      data-testid={`lead-col-${col.key}`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-white rounded-t-xl border border-b-0 border-gray-200 border-t-2 border-t-slate-300">
        <span className={`text-sm font-semibold truncate ${col.devId === null ? 'text-gray-400' : 'text-gray-700'}`}>
          {col.name}
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {hours > 0 && <span className="text-[11px] text-blue-500 tabular-nums">{fmtH(hours)}h</span>}
          <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full tabular-nums">{tasks.length}</span>
        </span>
      </div>
      <div
        ref={setNodeRef}
        className={`min-h-[120px] max-h-[65vh] overflow-y-auto flex flex-col gap-2 p-2 rounded-b-xl border border-t-0 transition-colors ${
          isOver ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200'
        }`}
      >
        <SortableContext items={tasks.map(i => `${col.key}:${i.task.id}`)} strategy={verticalListSortingStrategy}>
          {tasks.map(i => (
            <LeadCard key={`${col.key}:${i.task.id}`} col={col} colDisabled={cardsDroppableOff} task={i.task} side={i.side} onOpen={() => onOpen(i.task.id)} />
          ))}
        </SortableContext>
        {tasks.length === 0 && (
          <div className="flex-1 flex items-center justify-center text-xs text-gray-300 py-6 select-none">ריק</div>
        )}
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────
function LeadBoardInner({ mode }: { mode: 'lead' | 'developers' | 'qa' }) {
  const { user: me } = useCurrentUser();
  const [defaultFilterDone, setDefaultFilterDone] = useState(false);
  const { openTask } = useTaskModal();
  const [tasks,   setTasks]   = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [users,   setUsers]   = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState('o0');
  const [pastList, setPastList] = useState<Sprint[]>([]);
  const [pastTasks, setPastTasks] = useState<Record<number, Task[]>>({});
  const [error,   setError]   = useState('');
  const [planning, setPlanning] = useState(false);
  const [devFilter, setDevFilter] = useState<number | null>(null);
  const [activeDrag, setActiveDrag] = useState<{ task: Task; side: DevSide; colKey: string } | null>(null);
  const [overColKey, setOverColKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [tRes, sRes, uRes] = await Promise.all([
      fetch('/api/tasks?team=Development'),
      fetch('/api/sprints'),
      fetch('/api/users'),
    ]);
    const t = await tRes.json();
    const s = await sRes.json();
    const u = await uRes.json();
    setTasks(Array.isArray(t) ? t : []);
    setSprints(Array.isArray(s) ? s : []);
    setUsers(Array.isArray(u) ? u : []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Closed sprints (oldest → newest) come before the current / next / after-next tabs.
  useEffect(() => {
    fetch('/api/archive/sprints').then(r => r.ok ? r.json() : []).then((d: Sprint[]) => {
      setPastList(Array.isArray(d) ? d.slice(0, 3).reverse() : []);
    }).catch(() => {});
  }, []);

  const tabs = useMemo(
    () => [
      ...pastList.map(sp => ({ key: `p${sp.id}`, past: true, order: -1, status: null as TaskStatus | null, sprint: sp as Sprint | null })),
      ...[0, 1, 2].map(order => ({
        key: `o${order}`,
        past: false,
        order,
        status: SPRINT_STATUSES[order] as TaskStatus | null,
        sprint: (sprints.find(s => s.sprint_order === order) ?? null) as Sprint | null,
      })),
    ],
    [sprints, pastList],
  );
  // QA cares most about previous sprints: open on the latest closed one
  const [qaTabChosen, setQaTabChosen] = useState(false);
  useEffect(() => {
    if (mode !== 'qa' || qaTabChosen || pastList.length === 0) return;
    setQaTabChosen(true);
    setTab(`p${pastList[pastList.length - 1].id}`);
  }, [mode, qaTabChosen, pastList]);
  const current = tabs.find(t => t.key === tab) ?? tabs[tabs.length - 3];
  const devMode = mode === 'developers';
  const qaMode = mode === 'qa';
  const readOnly = current.past || devMode || qaMode;

  useEffect(() => {
    const sp = current.past ? current.sprint : null;
    if (!sp || pastTasks[sp.id]) return;
    fetch(`/api/archive/sprints/${sp.id}/tasks`).then(r => r.ok ? r.json() : []).then((d: Task[]) => {
      setPastTasks(prev => ({ ...prev, [sp.id]: (Array.isArray(d) ? d : []).filter(t => t.responsible_team === 'Development') }));
    });
  }, [current.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const [pastRefresh, setPastRefresh] = useState(0);
  // after a marker is saved: patch local state at once (summary updates immediately), then re-sync from the server
  const refreshAll = useCallback((id: string, patch: Partial<Task>) => {
    const apply = (ts: Task[]) => ts.map(t => t.id === id ? { ...t, ...patch } : t);
    setTasks(apply);
    setPastTasks(prev => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, apply(v)])));
    load();
    setPastRefresh(n => n + 1);
  }, [load]);
  useEffect(() => {
    if (mode !== 'qa') return;
    pastList.forEach(sp => {
      if (pastTasks[sp.id] && pastRefresh === 0) return;
      fetch(`/api/archive/sprints/${sp.id}/tasks`).then(r => r.ok ? r.json() : []).then((d: Task[]) => {
        setPastTasks(prev => ({ ...prev, [sp.id]: (Array.isArray(d) ? d : []).filter(t => t.responsible_team === 'Development') }));
      });
    });
  }, [mode, pastList, pastRefresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const sprintTasks = useMemo(
    () => current.past
      ? (current.sprint ? pastTasks[current.sprint.id] ?? [] : [])
      : tasks.filter(t =>
          t.status === current.status ||
          (t.sprint_plan === current.status && t.responsible_team !== 'Development'),
        ),
    [tasks, current.status, current.past, current.sprint, pastTasks],
  );

  const userName = useCallback(
    (id: number | null) => (id ? users.find(u => u.id === id)?.name ?? null : null),
    [users],
  );

  // Developers who work both sides (role in both lists, or assigned FE and BE on tasks) get ONE column,
  // placed in the Front-end group, holding all of their tasks.
  const dualIds = useMemo(() => {
    const ids = new Set<number>();
    for (const u of users) if (u.role && FE_ROLES.includes(u.role) && BE_ROLES.includes(u.role)) ids.add(u.id);
    const fe = new Set<number>(), be = new Set<number>();
    for (const t of sprintTasks) {
      if (t.frontend_dev_id) fe.add(t.frontend_dev_id);
      if (t.backend_dev_id) be.add(t.backend_dev_id);
    }
    fe.forEach(id => { if (be.has(id)) ids.add(id); });
    return ids;
  }, [users, sprintTasks]);

  const columns = useMemo(() => {
    const build = (side: DevSide, roles: string[]): ColumnDef[] => {
      const idKey = side === 'backend' ? 'backend_dev_id' : 'frontend_dev_id';
      const nameKey = side === 'backend' ? 'backend_dev_name' : 'frontend_dev_name';
      const map = new Map<number, string>();
      for (const u of users) if (u.role && roles.includes(u.role)) map.set(u.id, u.name);
      for (const t of sprintTasks) {
        const id = t[idKey] as number | null;
        if (id && !map.has(id)) map.set(id, (t[nameKey] as string | null | undefined) ?? userName(id) ?? String(id));
      }
      if (side === 'frontend') {
        for (const id of dualIds) if (!map.has(id)) map.set(id, userName(id) ?? String(id));
      } else {
        for (const id of dualIds) map.delete(id);
      }
      const devs = Array.from(map.entries())
        .sort((a, b) => a[1].localeCompare(b[1], 'he'))
        .map(([devId, name]): ColumnDef => ({ key: `${side}:${devId}`, side, devId, name, dual: dualIds.has(devId) }));
      devs.push({ key: `${side}:none`, side, devId: null, name: 'ללא מפתח' });
      return devs;
    };
    return {
      frontend: build('frontend', FE_ROLES),
      backend:  build('backend', BE_ROLES),
    };
  }, [users, sprintTasks, userName, dualIds]);

  const tasksFor = (col: ColumnDef): ColItem[] => {
    const idKey = col.side === 'backend' ? 'backend_dev_id' : 'frontend_dev_id';
    let list: ColItem[];
    if (col.dual) {
      list = [];
      for (const t of sprintTasks) {
        const f = t.frontend_dev_id === col.devId, b = t.backend_dev_id === col.devId;
        if (f || b) list.push({ task: t, side: f && b ? 'both' : f ? 'frontend' : 'backend' });
      }
    } else if (col.devId === null) {
      list = sprintTasks
        .filter(t => !t[idKey] && (col.side === 'backend' ? taskSides(t).be : taskSides(t).fe))
        .map(t => ({ task: t, side: col.side }));
    } else {
      list = sprintTasks.filter(t => t[idKey] === col.devId).map(t => ({ task: t, side: col.side }));
    }
    return sortForColumn(list.map(i => i.task)).map(t => list.find(i => i.task === t)!);
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // Pointer over a card -> that card. Pointer in a column's gap/empty area -> nearest card of that column
  // (or the column itself when it is empty). Outside every column -> no target (drop cancels).
  const collision: CollisionDetection = args => {
    const hits = pointerWithin(args);
    if (!hits.length) return [];
    const isCard = (id: unknown) => {
      const c = args.droppableContainers.find(d => d.id === id);
      return c?.data.current?.kind === 'card';
    };
    const cardHit = hits.find(h => isCard(h.id));
    if (cardHit) return [cardHit];
    const colHit = hits[0];
    const cards = args.droppableContainers.filter(
      d => d.data.current?.kind === 'card' && d.data.current?.colKey === colHit.id,
    );
    if (cards.length) {
      const near = closestCenter({ ...args, droppableContainers: cards });
      if (near.length) return [near[0]];
    }
    return [colHit];
  };

  const allCols = useMemo(() => [...columns.frontend, ...columns.backend], [columns]);

  const onDragStart = (e: DragStartEvent) => {
    if (readOnly) return;
    setError('');
    const d = e.active.data.current as { task: Task; side: DevSide; colKey: string } | undefined;
    setActiveDrag(d ? { task: d.task, side: d.side, colKey: d.colKey } : null);
    setOverColKey(d?.colKey ?? null);
  };

  const onDragOver = (e: DragOverEvent) => {
    const k = (e.over?.data.current as { colKey?: string } | undefined)?.colKey ?? null;
    setOverColKey(k);
  };

  const saveOrder = async (ids: string[]) => {
    setTasks(prev => prev.map(t => {
      const i = ids.indexOf(t.id);
      return i >= 0 ? { ...t, lead_order: i } : t;
    }));
    const res = await fetch('/api/tasks/lead-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orders: ids.map((id, i) => ({ id, order: i })) }),
    }).catch(() => null);
    if (!res || !res.ok) setError('שגיאה בשמירת סדר המשימות');
  };

  const onDragEnd = async (e: DragEndEvent) => {
    if (readOnly) { setActiveDrag(null); setOverColKey(null); return; }
    const drag = e.active.data.current as { task: Task; side: DevSide; colKey: string } | undefined;
    setActiveDrag(null);
    setOverColKey(null);
    const over = e.over?.data.current as
      | { kind: 'card' | 'col'; colKey: string; colSide: DevSide | 'any'; devId: number | null; taskId?: string }
      | undefined;
    if (!drag || !over) return;
    if (over.colSide !== 'any' && over.colSide !== drag.side) return;
    if (over.devId === null && over.colKey !== drag.colKey) return; // can't drop into "no developer"

    const targetCol = allCols.find(c => c.key === over.colKey);
    if (!targetCol) return;
    const taskId = drag.task.id;
    const targetIds = tasksFor(targetCol).map(i => i.task.id);

    // Same column: reorder
    if (over.colKey === drag.colKey) {
      if (over.kind !== 'card' || !over.taskId) return;
      const from = targetIds.indexOf(taskId);
      const to = targetIds.indexOf(over.taskId);
      if (from < 0 || to < 0 || from === to) return;
      await saveOrder(arrayMove(targetIds, from, to));
      return;
    }

    // Other column: reassign developer (+ position inside the column)
    const idKey = drag.side === 'backend' ? 'backend_dev_id' : 'frontend_dev_id';
    const nameKey = drag.side === 'backend' ? 'backend_dev_name' : 'frontend_dev_name';
    const currentDev = (drag.task[idKey] as number | null) ?? null;
    const changeDev = currentDev !== over.devId;

    const rest = targetIds.filter(id => id !== taskId);
    let idx = rest.length;
    if (over.kind === 'card' && over.taskId) {
      const overIdx = rest.indexOf(over.taskId);
      const a = e.active.rect.current.translated;
      const below = a ? a.top + a.height / 2 > e.over!.rect.top + e.over!.rect.height / 2 : false;
      if (overIdx >= 0) idx = overIdx + (below ? 1 : 0);
    }
    const newIds = [...rest.slice(0, idx), taskId, ...rest.slice(idx)];

    if (changeDev) {
      setTasks(prev => prev.map(t =>
        t.id === taskId ? { ...t, [idKey]: over.devId, [nameKey]: userName(over.devId) } : t,
      ));
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [idKey]: over.devId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'שגיאה בשיוך המשימה למפתח');
        load();
        return;
      }
    }
    await saveOrder(newIds);
    load();
  };

  const tabLabel = (t: typeof tabs[number]) =>
    sprintTitle(t.sprint, t.past ? '' : ['ספרינט נוכחי', 'ספרינט הבא', 'ספרינט הבא הבא'][t.order]);

  // Columns with no tasks are hidden; while dragging, all columns are shown so a task can be
  // dropped on any developer.
  const devOptions = useMemo(() => {
    const m = new Map<number, string>();
    for (const c of [...columns.frontend, ...columns.backend]) if (c.devId !== null) m.set(c.devId, c.name);
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1], 'he'));
  }, [columns]);

  // Developers screen: filter defaults to the logged-in developer; if they have no column, show everyone.
  useEffect(() => {
    if (mode !== 'developers' || defaultFilterDone || !me || loading) return;
    setDefaultFilterDone(true);
    if (devOptions.some(([id]) => id === me.id)) setDevFilter(me.id);
  }, [mode, defaultFilterDone, me, loading, devOptions]);

  const shownCount = devFilter === null
    ? sprintTasks.length
    : sprintTasks.filter(t => t.frontend_dev_id === devFilter || t.backend_dev_id === devFilter).length;

  const renderGroup = (title: string, cols: ColumnDef[]) => {
    // Every developer always has a column (even with no tasks); the "no developer" column
    // appears only when it actually holds tasks.
    const shown = cols
      .map(col => ({ col, items: tasksFor(col) }))
      .filter(x => devFilter !== null
        ? x.col.devId === devFilter
        : x.col.devId !== null || x.items.length > 0);
    if (shown.length === 0) return null;
    return (
      <section className="flex flex-col gap-2 flex-shrink-0">
        <h2 className="text-xs font-bold text-gray-500 tracking-wide px-1">{title}</h2>
        <div className="flex gap-3">
          {shown.map(({ col, items }) => (
            <LeadColumn
              key={col.key}
              col={col}
              tasks={items}
              activeSide={activeDrag?.side ?? null}
              activeColKey={activeDrag?.colKey ?? null}
              highlight={!!activeDrag && overColKey === col.key && activeDrag.colKey !== col.key}
              onOpen={id => openTask(id, load)}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <ViewModeContext.Provider value={mode}>
    <StageSavedContext.Provider value={qaMode ? refreshAll : null}>
    <div className={`flex flex-col h-full overflow-hidden ${devMode || qaMode ? '[&_[data-testid^=lead-card]]:!cursor-pointer' : ''}`} dir="rtl">
      <div className="flex items-center justify-between px-6 py-4 border-b bg-white flex-shrink-0">
        <div className="flex items-center gap-2 flex-1 justify-start">
          {!devMode && !qaMode && <Link
            href="/dev"
            className="text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded-lg transition-colors"
          >
            מבט על
          </Link>}
          {qaMode && <QAViewSwitch view="dev" />}
          <select
            value={devFilter ?? ''}
            onChange={e => setDevFilter(e.target.value ? Number(e.target.value) : null)}
            data-testid="lead-dev-filter"
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700"
          >
            <option value="">כל המפתחים</option>
            {devOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div className="text-center px-4 max-w-md flex-shrink">
          <h1 className="text-xl font-bold text-gray-800">{qaMode ? 'בדיקות' : devMode ? 'מפתחים' : 'תצוגת מפתחים'}</h1>
        </div>
        <div className="flex-1 flex justify-end">
          {!readOnly && <button
            onClick={() => setPlanning(true)}
            className="text-sm font-medium text-purple-600 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3 py-2 rounded-lg transition-colors"
          >
            + משימה מבקלוג
          </button>}
        </div>
      </div>

      <div className="flex border-b bg-white flex-shrink-0 px-4">
        {tabs.map((t, i) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            data-testid={`lead-tab-${i}`}
            className={`px-5 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              current.key === t.key
                ? (t.past ? 'border-gray-500 text-gray-700' : t.order === 0 ? 'border-emerald-500 text-emerald-700' : 'border-blue-500 text-blue-600')
                : (t.past ? 'border-transparent text-gray-400 hover:text-gray-600' : t.order === 0 ? 'border-transparent text-emerald-600 hover:text-emerald-700' : 'border-transparent text-gray-500 hover:text-gray-700')
            }`}
          >
            {t.past && <span className="block text-[10px] leading-none text-gray-400 mb-0.5">סגור</span>}
            {t.order === 0 && <span className="block text-[10px] leading-none text-emerald-600 font-semibold mb-0.5">נוכחי</span>}
            {tabLabel(t)}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-red-50 text-red-600 text-sm px-6 py-2 border-b flex-shrink-0">{error}</div>
      )}

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-400">טוען...</div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={collision}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={() => { setActiveDrag(null); setOverColKey(null); }}
        >
          <div className="flex-1 overflow-auto p-4">
            {/* own horizontal scroller so the scrollbar sits right under the columns */}
            {qaMode && <QASummary groups={tabs.map(t => ({
              key: t.key,
              past: t.past,
              label: tabLabel(t),
              tasks: t.past
                ? (t.sprint ? pastTasks[t.sprint.id] ?? [] : [])
                : tasks.filter(x => x.status === t.status || (x.sprint_plan === t.status && x.responsible_team !== 'Development')),
            }))} />}
            <div className="overflow-x-auto pb-3" data-testid="lead-columns-scroll">
              <div className="flex gap-8 items-start w-max">
                {renderGroup('Front-end', columns.frontend)}
                {renderGroup('Back-end', columns.backend)}
              </div>
            </div>
            {devFilter !== null && shownCount === 0 && (
              <div className="text-sm text-gray-400 py-10 text-center">אין למפתח זה משימות בספרינט הזה</div>
            )}
            {!readOnly && (
              <div className="mt-6 -mx-4">
                <WorkloadTable tasks={tasks} onRefresh={load} sprints={sprints} />
              </div>
            )}
          </div>
          <DragOverlay>
            {activeDrag && <CardView task={activeDrag.task} side={activeDrag.side} overlay />}
          </DragOverlay>
        </DndContext>
      )}

      {planning && (
        <PlanTaskModal
          sprintStatus={current.status as TaskStatus}
          sprintLabel={tabLabel(current)}
          onClose={() => setPlanning(false)}
          onPlanned={load}
        />
      )}
    </div>
    </StageSavedContext.Provider>
    </ViewModeContext.Provider>
  );
}

export default function LeadBoardPage({ mode = 'lead' }: { mode?: 'lead' | 'developers' | 'qa' }) {
  return (
    <Suspense fallback={null}>
      <LeadBoardInner mode={mode} />
    </Suspense>
  );
}
