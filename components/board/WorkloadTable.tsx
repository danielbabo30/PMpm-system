'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import type { Task, Holiday, UserVacation, Sprint } from '@/lib/types';
import { countWorkDays, countCombinedDaysOff, fmtDate, toLocalDateStr } from '@/lib/dateUtils';
import { Settings, X, Download } from 'lucide-react';

function Users({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
import { exportSprintToExcel } from '@/lib/sprintExcel';
import { useTaskModal } from '@/lib/taskModalContext';
import SprintManagementModal from './SprintManagementModal';
import { sprintTitle } from '@/lib/sprintLabel';

const SPRINT_STATUSES = ['Current Sprint', 'Next Sprint', 'Sprint After Next'] as const;

const DEFAULT_DAILY_HOURS = 8;

interface DevRow {
  devId: number;
  devName: string;
  beEffort: number;
  feEffort: number;
  availableHours: number | null;
  dailyHours: number;
  taskRefs: { id: string; title: string }[];
}

interface AllVacations { [userId: number]: UserVacation[] }
interface UserHours    { [userId: number]: number }

function buildWorkload(
  tasks: Task[],
  sprintStatus: string,
  sprintRange: { start: string; end: string } | null,
  holidays: Holiday[],
  allVacations: AllVacations,
  userDailyHours: UserHours,
): DevRow[] {
  const map = new Map<number, DevRow>();

  const ensure = (id: number, name: string): DevRow => {
    if (!map.has(id)) {
      const dailyHours = userDailyHours[id] ?? DEFAULT_DAILY_HOURS;
      let availableHours: number | null = null;
      if (sprintRange) {
        const totalDays = countWorkDays(sprintRange.start, sprintRange.end);
        const daysOff   = countCombinedDaysOff(
          [holidays, allVacations[id] ?? []],
          sprintRange.start,
          sprintRange.end,
        );
        const availableDays = Math.max(0, totalDays - daysOff);
        availableHours = availableDays * dailyHours;
      }
      map.set(id, { devId: id, devName: name, beEffort: 0, feEffort: 0, availableHours, dailyHours, taskRefs: [] });
    }
    return map.get(id)!;
  };

  for (const t of tasks) {
    // Include both Dev tasks in the sprint column AND non-Dev tasks planned for this sprint
    const inSprint = t.status === sprintStatus ||
      (t.sprint_plan === sprintStatus && t.responsible_team !== 'Development');
    if (!inSprint) continue;
    const ref = { id: t.id, title: t.title };
    if (t.backend_dev_id && t.backend_dev_name) {
      const row = ensure(t.backend_dev_id, t.backend_dev_name);
      row.beEffort += t.backend_remaining ?? t.backend_effort ?? 0;
      if (!row.taskRefs.some(r => r.id === t.id)) row.taskRefs.push(ref);
    }
    if (t.frontend_dev_id && t.frontend_dev_name) {
      const row = ensure(t.frontend_dev_id, t.frontend_dev_name);
      row.feEffort += t.frontend_remaining ?? t.frontend_effort ?? 0;
      if (!row.taskRefs.some(r => r.id === t.id)) row.taskRefs.push(ref);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.devName.localeCompare(b.devName, 'he'));
}

function fmtHours(h: number): string {
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

// ── Sprint Config Modal ───────────────────────────────────────────────────────
function SprintConfigModal({
  sprint, onSave, onClose,
}: {
  sprint: Sprint;
  onSave: (id: number, data: Partial<Sprint>) => Promise<void>;
  onClose: () => void;
}) {
  const [name,         setName]        = useState(sprint.name);
  const [start,        setStart]       = useState(sprint.start_date ?? '');
  const [freeze,       setFreeze]      = useState(sprint.code_freeze_date ?? '');
  const [testStart,    setTestStart]   = useState(sprint.testing_start_date ?? '');
  const [testEnd,      setTestEnd]     = useState(sprint.testing_end_date ?? '');
  const [qaDate,       setQaDate]      = useState(sprint.qa_date ?? '');
  const [saving,       setSaving]      = useState(false);

  const save = async () => {
    setSaving(true);
    await onSave(sprint.id, {
      name:                name.trim() || sprint.name,
      start_date:          start     || null,
      code_freeze_date:    freeze    || null,
      testing_start_date:  testStart || null,
      testing_end_date:    testEnd   || null,
      qa_date:             qaDate    || null,
    });
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="bg-white rounded-2xl p-6 w-[26rem] shadow-xl flex flex-col gap-4" dir="rtl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-800 text-base">הגדרות ספרינט</h3>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600"><X size={16} /></button>
        </div>

        {/* Sprint name */}
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600">שם הספרינט</label>
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </div>

        {/* Development dates */}
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">פיתוח</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">תאריך התחלה</label>
              <input type="date" className="border rounded-lg px-3 py-2 text-sm" value={start} onChange={e => setStart(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">קוד פריז</label>
              <input type="date" className="border rounded-lg px-3 py-2 text-sm" value={freeze} min={start} onChange={e => setFreeze(e.target.value)} />
            </div>
          </div>
          {start && freeze && (
            <p className="text-xs text-gray-400 mt-1">
              {fmtDate(start)} – {fmtDate(freeze)} · {countWorkDays(start, freeze)} ימי עבודה
            </p>
          )}
        </div>

        {/* QA / Testing dates */}
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">בדיקות ועלייה לסביבות</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">תחילת בדיקות</label>
              <input type="date" className="border rounded-lg px-3 py-2 text-sm" value={testStart} onChange={e => setTestStart(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">סיום בדיקות</label>
              <input type="date" className="border rounded-lg px-3 py-2 text-sm" value={testEnd} min={testStart} onChange={e => setTestEnd(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1 mt-3">
            <label className="text-xs font-medium text-gray-600">עלייה ל-QA / Preprod</label>
            <input type="date" className="border rounded-lg px-3 py-2 text-sm w-full" value={qaDate} onChange={e => setQaDate(e.target.value)} />
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button onClick={save} disabled={saving} className="bg-blue-500 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-600 disabled:opacity-50">
            {saving ? 'שומר...' : 'שמור'}
          </button>
          <button onClick={onClose} className="text-sm text-gray-400 px-4 py-2 hover:text-gray-600">ביטול</button>
        </div>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function WorkloadTable({ tasks, onRefresh, sprints: sprintsProp }: { tasks: Task[]; onRefresh?: () => void; sprints?: Sprint[] }) {
  const [activeTab, setActiveTab]           = useState(0);
  const [pastSprints, setPastSprints]      = useState<Sprint[]>([]);
  const [activePast, setActivePast]        = useState<number | null>(null);
  const [holidays, setHolidays]             = useState<Holiday[]>([]);
  const [allVacations, setAllVacations]     = useState<AllVacations>({});
  const [userDailyHours, setUserDailyHours] = useState<UserHours>({});
  const [sprintsLocal, setSprintsLocal]     = useState<Sprint[]>([]);
  const [editingSprint, setEditingSprint]   = useState<Sprint | null>(null);
  const [managingSprint, setManagingSprint] = useState<Sprint | null>(null);
  const [openPopover, setOpenPopover]       = useState<number | null>(null);
  const popoverRef                          = useRef<HTMLDivElement>(null);
  const { openTask } = useTaskModal();

  const sprints = sprintsProp ?? sprintsLocal;

  useEffect(() => {
    fetch('/api/archive/sprints').then(r => r.ok ? r.json() : []).then((d: Sprint[]) => setPastSprints(Array.isArray(d) ? d.slice(0, 3).reverse() : [])).catch(() => {});
    fetch('/api/holidays').then(r => r.json()).then(setHolidays);
    if (!sprintsProp) {
      fetch('/api/sprints').then(r => r.json()).then(setSprintsLocal);
    }
    fetch('/api/users').then(r => r.json()).then(async (users: Array<{ id: number; daily_hours: number | null }>) => {
      // Build daily_hours map
      const hoursMap: UserHours = {};
      for (const u of users) {
        if (u.daily_hours != null) hoursMap[u.id] = u.daily_hours;
      }
      setUserDailyHours(hoursMap);

      // Fetch vacations per user
      const entries = await Promise.all(
        users.map(u =>
          fetch(`/api/users/${u.id}/vacations`).then(r => r.json()).then(vacs => [u.id, vacs] as const)
        )
      );
      setAllVacations(Object.fromEntries(entries));
    });
  }, []);

  useEffect(() => {
    if (openPopover === null) return;
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [openPopover]);

  const saveSprint = async (id: number, data: Partial<Sprint>) => {
    const res = await fetch(`/api/sprints/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const updated: Sprint = await res.json();
      setSprintsLocal(prev => prev.map(s => s.id === updated.id ? updated : s));
      // If sprints come from parent, refresh parent data too
      if (sprintsProp) onRefresh?.();
    }
  };

  const activeSprint = sprints[activeTab] ?? null;
  const sprintStatus = SPRINT_STATUSES[activeTab];
  const sprintRange  = activeSprint?.start_date && activeSprint?.code_freeze_date
    ? { start: activeSprint.start_date, end: activeSprint.code_freeze_date }
    : null;
  // Availability counts only the days still ahead: from today (inclusive) once the sprint has started
  const today = toLocalDateStr(new Date());
  const remainingRange = useMemo(
    () => sprintRange ? { start: sprintRange.start > today ? sprintRange.start : today, end: sprintRange.end } : null,
    [sprintRange?.start, sprintRange?.end, today], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const sprintStarted = !!sprintRange && today > sprintRange.start;

  const rows = useMemo(
    () => buildWorkload(tasks, sprintStatus, remainingRange, holidays, allVacations, userDailyHours),
    [tasks, sprintStatus, remainingRange, holidays, allVacations, userDailyHours],
  );

  const sprintTaskCount = tasks.filter(t => t.status === sprintStatus).length;
  const totalBe  = rows.reduce((s, r) => s + r.beEffort,  0);
  const totalFe  = rows.reduce((s, r) => s + r.feEffort,  0);
  const totalAll = totalBe + totalFe;
  const hasDates = !!sprintRange;

  const sprintWorkDays = remainingRange ? countWorkDays(remainingRange.start, remainingRange.end) : null;
  const holidayDaysOff = remainingRange
    ? countCombinedDaysOff([holidays], remainingRange.start, remainingRange.end)
    : null;

  return (
    <div className="mx-4 mb-6 rounded-2xl border border-gray-200 bg-white shadow-sm" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-base font-bold text-gray-800">טבלת עומסים</span>
          <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full font-medium">
            {sprintTaskCount} משימות
          </span>
          {sprintRange && (
            <span className="text-xs text-gray-400">
              {fmtDate(sprintRange.start)} – {fmtDate(sprintRange.end)}
              {sprintWorkDays !== null && (
                <> · <strong>{sprintWorkDays}</strong> {sprintStarted ? 'ימי עבודה נותרו' : 'ימי עבודה'}</>
              )}
              {holidayDaysOff ? ` · ${holidayDaysOff} חגי ציבור` : ''}
              <span className="text-gray-300"> · חישוב עומסים בשעות</span>
            </span>
          )}
        </div>
        <button
          onClick={() => exportSprintToExcel(
            tasks,
            sprintStatus,
            sprintTitle(activeSprint, sprintStatus),
            activeSprint,
          )}
          disabled={sprintTaskCount === 0}
          title="הורד אקסל לספרינט זה"
          className="flex items-center gap-1.5 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Download size={14} />
          הורד אקסל
        </button>
      </div>

      {/* Tabs — tab text switches sprint, gear opens config, users icon opens management */}
      <div className="flex border-b">
        {pastSprints.map(ps => (
          <div key={`past-${ps.id}`} className={`flex items-center border-b-2 -mb-px ${activePast === ps.id ? 'border-gray-500' : 'border-transparent'}`}>
            <button
              onClick={() => setActivePast(ps.id)}
              className={`px-3 py-2.5 text-sm font-medium transition-colors ${activePast === ps.id ? 'text-gray-700' : 'text-gray-400 hover:text-gray-600'}`}
            >
              <span className="block text-[10px] leading-none text-gray-400 text-center mb-0.5">סגור</span>
              {sprintTitle(ps, ps.name)}
            </button>
          </div>
        ))}
        {(sprints.length ? sprints : SPRINT_STATUSES.map((s, i) => ({ id: i, sprint_order: i, name: s, start_date: null, code_freeze_date: null, updated_at: '' } as Sprint))).map((sprint, i) => (
          <div
            key={sprint.id}
            className={`flex items-center gap-1 border-b-2 -mb-px ${
              activeTab === i && activePast === null ? (sprint.sprint_order === 0 ? 'border-emerald-500' : 'border-blue-500') : 'border-transparent'
            }`}
          >
            <button
              onClick={() => { setActiveTab(i); setActivePast(null); }}
              className={`px-3 py-2.5 text-sm font-medium transition-colors ${
                sprint.sprint_order === 0
                  ? (activeTab === i && activePast === null ? 'text-emerald-700' : 'text-emerald-600 hover:text-emerald-700')
                  : (activeTab === i && activePast === null ? 'text-blue-600' : 'text-gray-500 hover:text-gray-700')
              }`}
            >
              {sprint.sprint_order === 0 && (
                <span className="block text-[10px] leading-none text-emerald-600 text-center mb-0.5 font-semibold">נוכחי</span>
              )}
              {sprintTitle(sprint, sprint.name)}
            </button>
            <button
              onClick={() => { setActiveTab(i); setManagingSprint(sprint); }}
              title="ניהול ספרינט — התקדמות מפתחים"
              className="p-1.5 text-gray-400 hover:text-purple-500 hover:bg-purple-50 rounded transition-colors"
            >
              <Users size={14} />
            </button>
            <button
              onClick={() => { setActiveTab(i); setEditingSprint(sprint); }}
              title="הגדרות ספרינט — תאריכים"
              className="p-1.5 ml-0.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded transition-colors"
            >
              <Settings size={15} />
            </button>
          </div>
        ))}
      </div>

      {activePast !== null && (
        <div className="text-center text-sm text-gray-400 py-8">
          ספרינט סגור — הנתונים המלאים זמינים בארכיון
        </div>
      )}

      {/* No dates hint */}
      {activePast === null && !hasDates && (
        <div className="text-xs text-amber-600 bg-amber-50 px-5 py-2 flex items-center gap-2">
          לחץ על ⚙️ להגדרת תאריכים לספרינט
        </div>
      )}

      {activePast !== null ? null : rows.length === 0 ? (
        <div className="text-center text-sm text-gray-400 py-8">
          אין מפתחים עם הערכת מאמץ בספרינט זה
        </div>
      ) : (
        <div className="overflow-x-auto overflow-y-auto max-h-[460px]">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs font-semibold uppercase tracking-wide">
                <th className="text-right px-5 py-3">מפתח</th>
                <th className="text-center px-4 py-3">שע׳ BE</th>
                <th className="text-center px-4 py-3">שע׳ FE</th>
                <th className="text-center px-4 py-3">סה״כ שע׳</th>
                {hasDates && <th className="text-center px-4 py-3">שעות פנויות</th>}
                <th className="text-right px-4 py-3">עומס</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map(row => {
                const total     = row.beEffort + row.feEffort;
                const avail     = row.availableHours;
                const freeHours = avail !== null ? avail - total : null;
                const loadPct   = avail && avail > 0 ? Math.round((total / avail) * 100) : null;
                const barPct    = loadPct !== null ? Math.min(loadPct, 100) : 0;
                const overload  = loadPct !== null && loadPct > 100;
                const barColor  =
                  loadPct === null ? 'bg-blue-400'
                  : loadPct > 100  ? 'bg-red-500'
                  : loadPct >= 90  ? 'bg-red-500'
                  : loadPct >= 70  ? 'bg-orange-400'
                  : 'bg-green-400';

                return (
                  <tr key={row.devId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                          {row.devName[0]}
                        </div>
                        <div className="flex flex-col">
                          <span className="font-medium text-gray-800">{row.devName}</span>
                          <span className="text-xs text-gray-400">{fmtHours(row.dailyHours)} שע׳/יום</span>
                        </div>
                        {/* Task count badge + popover */}
                        <div className="relative" ref={openPopover === row.devId ? popoverRef : undefined}>
                          <button
                            onClick={() => setOpenPopover(openPopover === row.devId ? null : row.devId)}
                            className="text-xs font-semibold bg-gray-100 hover:bg-blue-100 text-gray-600 hover:text-blue-700 px-2 py-0.5 rounded-full transition-colors"
                            title="לחץ לצפייה במשימות"
                          >
                            {row.taskRefs.length} משימות
                          </button>
                          {openPopover === row.devId && (
                            <div className="absolute top-7 right-0 z-30 bg-white border border-gray-200 rounded-xl shadow-xl py-1 min-w-[220px] max-h-60 overflow-y-auto">
                              <div className="px-3 py-1.5 text-xs font-semibold text-gray-400 border-b">
                                משימות {row.devName}
                              </div>
                              {row.taskRefs.map(t => (
                                <button
                                  key={t.id}
                                  onClick={() => { setOpenPopover(null); openTask(t.id, onRefresh ?? (() => {})); }}
                                  className="w-full text-right px-3 py-2 text-sm hover:bg-blue-50 hover:text-blue-700 transition-colors flex items-start gap-2"
                                >
                                  <span className="text-xs text-gray-400 shrink-0 mt-0.5">#{t.id}</span>
                                  <span className="flex-1 text-right leading-snug">{t.title}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {overload && (
                          <span className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                            עומס יתר
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.beEffort > 0
                        ? <span className="font-semibold text-green-700">{fmtHours(row.beEffort)}</span>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.feEffort > 0
                        ? <span className="font-semibold text-blue-700">{fmtHours(row.feEffort)}</span>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-bold text-gray-900">{fmtHours(total)}</span>
                    </td>
                    {hasDates && (
                      <td className="px-4 py-3 text-center">
                        {freeHours !== null
                          ? <span className={`font-semibold ${freeHours < 0 ? 'text-red-600' : freeHours === 0 ? 'text-orange-500' : 'text-gray-700'}`}>
                              {fmtHours(freeHours)}
                            </span>
                          : <span className="text-gray-300">—</span>}
                      </td>
                    )}
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden min-w-[60px]">
                          <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${barPct}%` }} />
                        </div>
                        <span className={`text-xs w-10 text-left ${overload ? 'font-bold text-red-600' : 'text-gray-500'}`}>
                          {loadPct !== null ? `${loadPct}%` : '—'}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-gray-50 font-semibold text-gray-700 border-t-2 border-gray-200">
                <td className="px-5 py-3 text-sm">סה״כ</td>
                <td className="px-4 py-3 text-center text-green-700">{fmtHours(totalBe)}</td>
                <td className="px-4 py-3 text-center text-blue-700">{fmtHours(totalFe)}</td>
                <td className="px-4 py-3 text-center text-gray-900">{fmtHours(totalAll)}</td>
                {hasDates && <td className="px-4 py-3" />}
                <td className="px-4 py-3" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {editingSprint && (
        <SprintConfigModal
          sprint={editingSprint}
          onSave={saveSprint}
          onClose={() => setEditingSprint(null)}
        />
      )}

      {managingSprint && (() => {
        const mgIdx = sprints.findIndex(s => s.id === managingSprint.id);
        const mgStatus = mgIdx >= 0 ? SPRINT_STATUSES[mgIdx] : null;
        return (
          <SprintManagementModal
            sprint={managingSprint}
            tasks={tasks.filter(t =>
              mgStatus
                ? t.status === mgStatus ||
                  (t.sprint_plan === mgStatus && t.responsible_team !== 'Development')
                : false
            )}
            onClose={() => setManagingSprint(null)}
            onRefresh={onRefresh ?? (() => {})}
          />
        );
      })()}
    </div>
  );
}
