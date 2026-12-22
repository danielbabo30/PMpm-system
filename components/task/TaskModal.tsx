'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Modal from '@/components/ui/Modal';
import { useTaskModal } from '@/lib/taskModalContext';
import UserPicker from './UserPicker';
import DescriptionEditor from './DescriptionEditor';
import ExternalLinks from './ExternalLinks';
import Attachments from './Attachments';
import CommentThread from './CommentThread';
import TaskHistoryPanel from './TaskHistoryPanel';
import { createAzureUs } from '@/lib/azureCreateUs'; // AZURE-DEV-BTN
import AzureTasksView from './AzureTasksView'; // AZURE-DEV-BTN
import { TRANSFER_RULES, STATUS_LABELS, BOARD_COLUMNS, TEAM_LABELS } from '@/lib/constants';
import type { Task, Team, Priority, TaskStatus } from '@/lib/types';
import { sideProgress } from '@/lib/progress';
import type { DevSide } from '@/lib/progress';
import { Copy, Trash2, ArrowRightLeft, CheckSquare, Square, History, Sparkles, Snowflake, Lock, LockOpen, Save, X, Archive } from 'lucide-react';
import AISpecChat from './AISpecChat';
import ChecklistView from './ChecklistView';
import { useCurrentUser } from '@/lib/userContext';

interface TaskModalProps {
  taskId: string | null;
  onClose: () => void;
  onUpdate: () => void;
}

function CheckToggle({ label, title, checked, onChange, activeClass, iconClass }: {
  label: string;
  title?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  activeClass: string;
  iconClass: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={() => onChange(!checked)}
      className={`flex items-center gap-2 text-sm transition-colors ${checked ? activeClass : 'text-gray-500 hover:text-gray-700'}`}
    >
      {checked ? <CheckSquare size={18} className={iconClass} /> : <Square size={18} className="text-gray-300" />}
      {label}
    </button>
  );
}

function CompleteButton({ done, onClick }: { done: boolean; onClick: () => void }) {
  if (done) {
    return <span className="text-xs px-2 py-2 rounded-md bg-green-50 text-green-700 font-medium whitespace-nowrap">הושלם ✓</span>;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-xs px-2 py-2 rounded-md bg-green-100 text-green-700 hover:bg-green-200 font-medium transition-colors whitespace-nowrap"
    >
      הושלם
    </button>
  );
}

function SideProgressRow({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="col-span-4 flex items-center gap-3 -mt-1">
      <span className="text-xs text-gray-500 shrink-0 w-20">{label}</span>
      <input
        type="range" min={0} max={100} step={5}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="flex-1 accent-blue-500"
      />
      <span className={`text-sm font-bold w-10 text-left tabular-nums ${
        value === 100 ? 'text-green-600' : value >= 50 ? 'text-blue-600' : 'text-gray-600'
      }`}>
        {value}%
      </span>
    </div>
  );
}

export default function TaskModal({ taskId, onClose, onUpdate }: TaskModalProps) {
  const { user } = useCurrentUser();
  const { openTask } = useTaskModal();
  const [task,         setTask]        = useState<Task | null>(null);
  const [editing,      setEditing]     = useState<Partial<Task>>({});
  const [saving,       setSaving]      = useState(false);
  const sideTimers = useRef<Partial<Record<DevSide, ReturnType<typeof setTimeout>>>>({});
  const [sideProg, setSideProg] = useState<Partial<Record<DevSide, number>>>({});
  const [deleting,     setDeleting]    = useState(false);
  const [transferring, setTransferring]= useState<string | null>(null);
  const [error,        setError]       = useState('');
  const [showHistory,        setShowHistory]        = useState(false);
  const [showAzureTasks,     setShowAzureTasks]     = useState(false); // AZURE-DEV-BTN
  useEffect(() => { // opened via the card's Azure icon → jump straight to the Azure tasks view
    if (!taskId || typeof window === 'undefined') return;
    const hit = sessionStorage.getItem('pm-open-azure') === taskId;
    sessionStorage.removeItem('pm-open-azure');
    setShowAzureTasks(hit); if (hit) setShowChecklist(false);
  }, [taskId]);
  const [showAISpec,         setShowAISpec]         = useState(false);
  const [showDeleteConfirm,  setShowDeleteConfirm]  = useState(false);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [archiving,          setArchiving]          = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [duplicatedId,       setDuplicatedId]       = useState<string | null>(null);
  const [duplicating,        setDuplicating]        = useState(false);
  const [duplicates,         setDuplicates]         = useState<Task[]>([]);
  const [showChecklist,      setShowChecklist]      = useState(false);
  const duplicateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!taskId) return;
    const [taskRes, dupRes] = await Promise.all([
      fetch(`/api/tasks/${taskId}`),
      fetch(`/api/tasks/${taskId}/duplicates`).catch(() => null),
    ]);
    const data = await taskRes.json();
    if (!data?.id) return; // guard against error responses
    const dups = dupRes ? await dupRes.json().catch(() => []) : [];
    setTask(data);
    setDuplicates(Array.isArray(dups) ? dups : []);
    setEditing({});
    // Mark task as viewed by current user
    fetch(`/api/tasks/${taskId}/view`, { method: 'POST' }).catch(() => {});
  }, [taskId]);

  // Reload task data without clearing unsaved edits (for immediate-save toggles)
  const reloadTask = useCallback(async () => {
    if (!taskId) return;
    const res = await fetch(`/api/tasks/${taskId}`);
    const data = await res.json();
    setTask(data);
  }, [taskId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const handler = (e: Event) => {
      const { fromId, newId } = (e as CustomEvent<{ fromId: string; newId: string }>).detail;
      if (fromId !== taskId) return;
      setDuplicatedId(newId);
      if (duplicateTimerRef.current) clearTimeout(duplicateTimerRef.current);
      duplicateTimerRef.current = setTimeout(() => setDuplicatedId(null), 15000);
    };
    window.addEventListener('task-duplicated', handler);
    return () => window.removeEventListener('task-duplicated', handler);
  }, [taskId]);

  if (!task) return null;

  const merged   = { ...task, ...editing };
  const isDirty  = Object.keys(editing).length > 0;

  const patchTask = (body: Record<string, unknown>) =>
    fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  // Immediate-save checkbox (does not mark the form as having unsaved edits)
  const saveFlag = (field: 'tests_passed' | 'env_dev' | 'env_preprod' | 'env_prod', val: boolean | number) => {
    const num = typeof val === 'boolean' ? (val ? 1 : 0) : val;
    setTask(t => (t ? { ...t, [field]: num } as Task : t));
    patchTask({ [field]: num }).then(() => { reloadTask(); onUpdate(); });
  };

  const sideValue = (side: DevSide) => sideProg[side] ?? sideProgress(merged, side);

  // Hours ⇄ progress link: remaining = effort × (1 − progress)
  const remainingFor = (effort: number | null | undefined, pct: number) =>
    effort && effort > 0 ? Math.round(effort * (1 - pct / 100) * 10) / 10 : null;

  const changeEffort = (side: DevSide, v: number | null) => {
    const eK = `${side}_effort`, rK = `${side}_remaining`;
    setEditing(p => {
      const cur = { ...merged, ...p } as Task;
      return { ...p, [eK]: v, [rK]: remainingFor(v, sideProgress(cur, side)) };
    });
  };

  const changeRemaining = (side: DevSide, v: number | null) => {
    const eK = `${side}_effort` as 'backend_effort' | 'frontend_effort';
    const rK = `${side}_remaining`, pK = `${side}_progress`;
    setEditing(p => {
      const effort = ({ ...merged, ...p } as Task)[eK];
      const next: Partial<Task> = { ...p, [rK]: v };
      if (v != null && effort && effort > 0) {
        (next as Record<string, unknown>)[pK] = Math.max(0, Math.min(100, Math.round((1 - v / effort) * 100)));
      }
      return next;
    });
  };

  const commitSide = (side: DevSide, v: number, immediate = false) => {
    setSideProg(p => ({ ...p, [side]: v }));
    clearTimeout(sideTimers.current[side]);
    // drop pending unsaved edits of this side's hours/progress — the slider value wins
    setEditing(p => {
      const n = { ...p } as Record<string, unknown>;
      delete n[`${side}_remaining`];
      delete n[`${side}_progress`];
      return n as Partial<Task>;
    });
    const effort = side === 'backend' ? merged.backend_effort : merged.frontend_effort;
    const run = () => {
      patchTask({
        [side === 'backend' ? 'backend_progress' : 'frontend_progress']: v,
        ...(effort && effort > 0 ? { [`${side}_remaining`]: remainingFor(effort, v) } : {}),
      })
        .then(() => reloadTask())
        .then(() => {
          onUpdate();
          setSideProg(p => {
            if (p[side] !== v) return p;
            const next = { ...p };
            delete next[side];
            return next;
          });
        });
    };
    if (immediate) run(); else sideTimers.current[side] = setTimeout(run, 300);
  };

  const handleClose = () => {
    if (isDirty) { setShowUnsavedConfirm(true); return; }
    onClose();
  };

  const save = async () => {
    if (!Object.keys(editing).length) return;
    setSaving(true);
    setError('');
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing),
    });
    setSaving(false);
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || 'שגיאה בשמירה');
      return;
    }
    await load();
    onUpdate();
  };

  const transfer = async (rule: typeof TRANSFER_RULES[0]) => {
    const key = `${rule.toTeam}-${rule.toStatus}`;
    setError('');
    setTransferring(key);
    // If the task is sprint-planned and moving to Development, land in that sprint directly
    const toStatus = (rule.toTeam === 'Development' && task.sprint_plan)
      ? task.sprint_plan
      : rule.toStatus;
    const res = await fetch(`/api/tasks/${task.id}/transfer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toTeam: rule.toTeam, toStatus }),
    });
    setTransferring(null);
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || 'שגיאה בהעברה');
      return;
    }
    await load();
    onUpdate();
  };

  const duplicate = async () => {
    setDuplicating(true);
    const res = await fetch(`/api/tasks/${task.id}/duplicate`, { method: 'POST' });
    const data = await res.json();
    setDuplicating(false);
    if (data.newId) {
      window.dispatchEvent(new CustomEvent('task-duplicated', { detail: { fromId: task.id, newId: data.newId } }));
    }
    onUpdate();
  };

  const deleteTask = async () => {
    setDeleting(true);
    await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
    setDeleting(false);
    onUpdate();
    onClose();
  };

  const archiveTask = async () => {
    setArchiving(true);
    await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_archived: 1, status: 'Done' }),
    });
    setArchiving(false);
    onUpdate();
    onClose();
  };

  const applicableTransfers = TRANSFER_RULES.filter((r) => r.fromTeam === task.responsible_team);
  const isDevTeam  = merged.responsible_team === 'Development';
  const statusOptions: TaskStatus[] = (BOARD_COLUMNS[merged.responsible_team] ?? []) as TaskStatus[];

  // Role filters + auto-assign logic per team for the "גורם מבצע" picker
  const assigneeRoles: import('@/lib/types').UserRole[] | undefined =
    merged.responsible_team === 'Design'        ? ['UI', 'UX'] :
    merged.responsible_team === 'Specification' ? ['מנתח מערכות'] :
    merged.responsible_team === 'QA'            ? ['QA'] :
    undefined;

  // preferRole: auto-assign to the ONE person with this role
  // (Design → UX by default; Spec/QA use autoAssign because their roles list is already narrow)
  const assigneePreferRole: import('@/lib/types').UserRole | undefined =
    merged.responsible_team === 'Design' ? 'UX' : undefined;

  const autoAssignAssignee =
    merged.responsible_team === 'Specification' ||
    merged.responsible_team === 'QA';

  return (
    <Modal open={true} onClose={handleClose} wide={true} noPadding={true}>
      <div className="flex gap-0 flex-1 min-h-0" dir="rtl">
      {/* ── History panel (side) ── */}
      {showHistory && task && (
        <div className="w-80 flex-shrink-0 border-l border-gray-200 overflow-y-auto">
          <TaskHistoryPanel taskId={task.id} onClose={() => setShowHistory(false)} />
        </div>
      )}
      {/* ── Main content ── */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
      {/* ── Sticky header ── */}
      <div className="px-6 pt-4 pb-3 border-b border-gray-100 bg-white flex-shrink-0">
        <div className="flex items-start gap-3">
          <div className="flex flex-col flex-1 gap-1">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <span>#{task.id}</span>
              {task.parent_id && (
                <button
                  onClick={() => openTask(String(task.parent_id), onUpdate)}
                  className="hover:text-blue-500 hover:underline transition-colors"
                >
                  ← #{task.parent_id}
                </button>
              )}
            </div>
            <input
              className="text-xl font-bold text-gray-900 border-b border-transparent hover:border-gray-200 focus:border-blue-400 focus:outline-none w-full py-1"
              value={merged.title ?? ''}
              placeholder="כותרת המשימה"
              autoFocus={!task.title}
              onChange={(e) => setEditing((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Save button */}
            <button
              onClick={save}
              disabled={saving || !isDirty}
              title="שמור שינויים"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                isDirty
                  ? 'bg-blue-500 text-white hover:bg-blue-600'
                  : 'bg-gray-100 text-gray-300 cursor-not-allowed'
              } disabled:opacity-50`}
            >
              <Save size={14} />
              {saving ? 'שומר...' : 'שמור'}
            </button>
            {/* Flag toggle */}
            <div className="flex items-center rounded-lg border border-gray-200 overflow-hidden">
              {([0, 1, 2] as const).map((val) => (
                <button
                  key={val}
                  title={val === 0 ? 'ללא דגל' : val === 1 ? 'ספרינט קרוב' : 'דחיפות גבוהה'}
                  onClick={() => {
                    const newFlag = merged.flag === val ? 0 : val;
                    setEditing(p => ({ ...p, flag: newFlag }));
                    fetch(`/api/tasks/${task.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ flag: newFlag }),
                    }).then(() => { reloadTask(); onUpdate(); });
                  }}
                  className={`px-2 py-1.5 text-sm transition-colors border-r last:border-r-0 border-gray-200 ${
                    merged.flag === val && val > 0
                      ? 'bg-red-50 text-red-600'
                      : val === 0
                        ? 'text-gray-400 hover:bg-gray-50'
                        : 'text-gray-400 hover:bg-red-50 hover:text-red-500'
                  }`}
                >
                  {val === 0 ? <span className="text-xs">—</span> : val === 1 ? '🚩' : '🚩🚩'}
                </button>
              ))}
            </div>

            {/* AI Spec button — visible only for Specification team + admin users */}
            {task.responsible_team === 'Specification' && user?.is_admin === 1 && (
              <button
                onClick={() => setShowAISpec(true)}
                title="כתיבת אפיון עם AI"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-50 text-violet-600 hover:bg-violet-100 border border-violet-200 transition-colors"
              >
                <Sparkles size={14} />
                אפיון AI
              </button>
            )}
            <button
              onClick={() => { setShowChecklist(c => !c); setShowAzureTasks(false); }}
              title="רשימת משימות"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                showChecklist
                  ? 'bg-blue-500 text-white'
                  : 'text-gray-500 hover:text-blue-600 hover:bg-blue-50 border border-gray-200'
              }`}
            >
              <CheckSquare size={15} />
              משימות
            </button>
            {/* AZURE-DEV-BTN */}
            {merged.us_link && /^https?:\/\//i.test(merged.us_link) ? (
              <button type="button" title="משימות ב-Azure DevOps" aria-label="משימות ב-Azure DevOps"
                onClick={() => { setShowAzureTasks(a => !a); setShowChecklist(false); }}
                className={`p-2 rounded-lg ${showAzureTasks ? 'bg-[#0078d4] text-white' : 'text-[#0078d4] hover:bg-blue-50'}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M22 4.5v13.3l-5.3 4.2-8.2-3v3l-5.5-6.8 13.3 1.1V5.1L22 4.5zM17.3 5.4L9.5 2v2.9L2.8 7.3 2 16.7l4.4 1.5V8.9l10.9-3.5z"/>
                </svg>
              </button>
            ) : (
              <button type="button" title="פתיחת טיקט" aria-label="פתיחת טיקט"
                onClick={() => task && createAzureUs(task.id, merged.title ?? task.title)}
                className="p-2 rounded-lg text-gray-400 hover:text-[#0078d4] hover:bg-blue-50">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M22 4.5v13.3l-5.3 4.2-8.2-3v3l-5.5-6.8 13.3 1.1V5.1L22 4.5zM17.3 5.4L9.5 2v2.9L2.8 7.3 2 16.7l4.4 1.5V8.9l10.9-3.5z"/>
                </svg>
              </button>
            )}
            <button
              onClick={() => setShowHistory(h => !h)}
              title="היסטוריית פעולות"
              className={`p-2 rounded-lg transition-colors ${showHistory ? 'text-blue-600 bg-blue-50' : 'text-gray-400 hover:text-blue-500 hover:bg-blue-50'}`}
            >
              <History size={18} />
            </button>
            <button onClick={duplicate} disabled={duplicating} title="שכפל" className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg disabled:opacity-50">
              {duplicating
                ? <span className="block w-[18px] h-[18px] border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin" />
                : <Copy size={18} />}
            </button>
            {(user?.is_admin === 1 || user?.role === 'מנתח מערכות') && merged.status === 'Done' && !task.is_archived && (
              <button
                onClick={() => setShowArchiveConfirm(true)}
                disabled={archiving}
                title="סיים וסגור משימה"
                className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg disabled:opacity-40"
              >
                <Archive size={18} />
              </button>
            )}
            <button onClick={() => setShowDeleteConfirm(true)} disabled={deleting} title="מחק" className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-40">
              <Trash2 size={18} />
            </button>
            <div className="w-px h-5 bg-gray-200" />
            <button onClick={handleClose} title="סגור" className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg">
              <X size={18} />
            </button>
          </div>
        </div>

      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
      {showAzureTasks && merged.us_link ? (
        <AzureTasksView taskId={task.id} usLink={merged.us_link} />
      ) : showChecklist ? (
        <ChecklistView taskId={task.id} />
      ) : (
      <div className="flex flex-col gap-5">

        {duplicatedId && (
          <div className="flex items-center justify-between gap-3 bg-green-50 border border-green-200 rounded-xl px-4 py-3">
            <div className="flex items-center gap-2 text-green-700 font-medium text-sm">
              <span className="text-lg">✓</span>
              <span>המשימה שוכפלה בהצלחה!</span>
              <button
                onClick={() => { setDuplicatedId(null); openTask(duplicatedId, onUpdate); }}
                className="text-blue-600 hover:underline font-semibold"
              >
                עבור למשימה #{duplicatedId}
              </button>
            </div>
            <button onClick={() => setDuplicatedId(null)} className="text-green-400 hover:text-green-600 text-lg leading-none">×</button>
          </div>
        )}

        {error && <div className="bg-red-50 text-red-600 text-sm px-3 py-2 rounded-lg">{error}</div>}

        {/* Meta row */}
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-600">צוות אחראי</label>
            <select
              className="border rounded-lg px-3 py-2 text-sm"
              value={merged.responsible_team}
              onChange={(e) => setEditing((p) => ({ ...p, responsible_team: e.target.value as Team }))}
            >
              {(['Specification', 'Design', 'Development', 'QA'] as Team[]).map((t) => (
                <option key={t} value={t}>{TEAM_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-600">סטטוס</label>
            <select
              className="border rounded-lg px-3 py-2 text-sm"
              value={merged.status}
              onChange={(e) => setEditing((p) => ({ ...p, status: e.target.value as TaskStatus }))}
            >
              {statusOptions.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-600">עדיפות</label>
            <select
              className="border rounded-lg px-3 py-2 text-sm"
              value={merged.priority}
              onChange={(e) => setEditing((p) => ({ ...p, priority: e.target.value as Priority }))}
            >
              {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                <option key={p} value={p}>{p === 'Low' ? 'נמוך' : p === 'Medium' ? 'בינוני' : p === 'High' ? 'גבוה' : 'דחוף'}</option>
              ))}
            </select>
          </div>
          {task.responsible_team !== 'Development' && (
          <UserPicker
            label="גורם מבצע"
            value={merged.assignee_id ?? null}
            onChange={id => setEditing(p => ({ ...p, assignee_id: id }))}
            roles={assigneeRoles}
            autoAssign={autoAssignAssignee}
            preferRole={assigneePreferRole}
          />
          )}
        </div>

        {/* Description */}
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600">תיאור</label>
          <DescriptionEditor
            value={merged.description ?? ''}
            onChange={v => setEditing(p => ({ ...p, description: v }))}
            placeholder="תיאור המשימה..."
          />
        </div>

        {/* Attached Word / PDF files */}
        <Attachments taskId={task.id} />

        {/* Freeze + spec/design locks */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => {
              const newVal = merged.is_frozen ? 0 : 1;
              setEditing((p) => ({ ...p, is_frozen: newVal }));
              fetch(`/api/tasks/${task.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_frozen: newVal }),
              }).then(() => { reloadTask(); onUpdate(); });
            }}
            className={`flex items-center gap-2 text-sm transition-colors ${
              merged.is_frozen
                ? 'text-blue-500 hover:text-blue-700'
                : 'text-gray-400 hover:text-blue-500'
            }`}
          >
            <Snowflake size={18} className={merged.is_frozen ? 'text-blue-400' : 'text-gray-300'} />
            משימה בהקפאה
          </button>

          {task.responsible_team !== 'Development' && (<>
          <button
            onClick={() => {
              const newVal = merged.is_spec_locked ? 0 : 1;
              setEditing((p) => ({ ...p, is_spec_locked: newVal }));
              fetch(`/api/tasks/${task.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_spec_locked: newVal }),
              }).then(() => { reloadTask(); onUpdate(); });
            }}
            className={`flex items-center gap-2 text-sm transition-colors ${
              merged.is_spec_locked
                ? 'text-purple-600 hover:text-purple-800'
                : 'text-gray-400 hover:text-purple-500'
            }`}
          >
            {merged.is_spec_locked
              ? <Lock size={18} className="text-purple-500" />
              : <LockOpen size={18} className="text-gray-300" />
            }
            אפיון סגור
          </button>

          <button
            onClick={() => {
              const newVal = merged.is_design_locked ? 0 : 1;
              setEditing((p) => ({ ...p, is_design_locked: newVal }));
              fetch(`/api/tasks/${task.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_design_locked: newVal }),
              }).then(() => { reloadTask(); onUpdate(); });
            }}
            className={`flex items-center gap-2 text-sm transition-colors ${
              merged.is_design_locked
                ? 'text-pink-600 hover:text-pink-800'
                : 'text-gray-400 hover:text-pink-500'
            }`}
          >
            {merged.is_design_locked
              ? <Lock size={18} className="text-pink-500" />
              : <LockOpen size={18} className="text-gray-300" />
            }
            עיצוב סגור
          </button>
          </>)}
        </div>

        {/* Tests + environments */}
        <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-gray-600">בדיקות</span>
        <div className="flex items-center gap-4 flex-wrap">
          <CheckToggle
            label="בוצעו תרחישי בדיקות"
            checked={!!merged.tests_passed}
            onChange={v => saveFlag('tests_passed', v)}
            activeClass="text-green-600"
            iconClass="text-green-500"
          />
          <CheckToggle
            label="DEV"
            title="הועלה לסביבת DEV"
            checked={!!merged.env_dev}
            onChange={v => saveFlag('env_dev', v ? 1 : 0)}
            activeClass="text-sky-600"
            iconClass="text-sky-500"
          />
          <CheckToggle
            label="PP"
            title="הועלה לסביבת PREPROD"
            checked={!!merged.env_preprod}
            onChange={v => saveFlag('env_preprod', v ? 1 : 0)}
            activeClass="text-amber-600"
            iconClass="text-amber-500"
          />
          <CheckToggle
            label="P"
            title="הועלה לסביבת PROD"
            checked={!!merged.env_prod}
            onChange={v => saveFlag('env_prod', v ? 1 : 0)}
            activeClass="text-emerald-700"
            iconClass="text-emerald-600"
          />
        </div>
        </div>

        {/* Dev-specific fields */}
        <div className="border rounded-xl p-4 flex flex-col gap-3 bg-green-50">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-green-700">שדות פיתוח</span>
              <div className="flex rounded-lg border border-green-200 overflow-hidden text-xs font-medium">
                {(['both', 'backend', 'frontend'] as const).map((val) => (
                  <button
                    key={val}
                    onClick={() => {
                      const updates: Partial<Task> = { dev_side: val };
                      if (val === 'frontend') { updates.backend_dev_id = null; updates.backend_effort = null; updates.backend_remaining = null; }
                      if (val === 'backend')  { updates.frontend_dev_id = null; updates.frontend_effort = null; updates.frontend_remaining = null; }
                      setEditing(p => ({ ...p, ...updates }));
                    }}
                    className={`px-3 py-1.5 transition-colors ${
                      merged.dev_side === val
                        ? 'bg-green-600 text-white'
                        : 'bg-white text-gray-500 hover:bg-green-50'
                    }`}
                  >
                    {val === 'both' ? 'Full Stack' : val === 'backend' ? 'Back-end בלבד' : 'Front-end בלבד'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-3 gap-y-3 items-end">
              {(merged.dev_side === 'both' || merged.dev_side === 'backend') && (
                <>
                  <UserPicker label="מפתח Back-end" value={merged.backend_dev_id ?? null}
                    onChange={id => setEditing(p => ({ ...p, backend_dev_id: id }))}
                    roles={['מפתח Be', 'Fs', 'ראש צוות פיתוח']} />
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-600">הערכת שעות BE</label>
                    <input type="number" className="border rounded-lg px-3 py-2 text-sm"
                      value={merged.backend_effort ?? ''}
                      onChange={(e) => changeEffort('backend', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-600">זמן שנותר BE</label>
                    <input type="number" className="border rounded-lg px-3 py-2 text-sm"
                      value={merged.backend_remaining ?? ''}
                      onChange={(e) => changeRemaining('backend', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <CompleteButton done={sideValue('backend') >= 100} onClick={() => commitSide('backend', 100, true)} />
                  <SideProgressRow label="התקדמות BE" value={sideValue('backend')} onChange={v => commitSide('backend', v)} />
                </>
              )}
              {(merged.dev_side === 'both' || merged.dev_side === 'frontend') && (
                <>
                  <UserPicker label="מפתח Front-end" value={merged.frontend_dev_id ?? null}
                    onChange={id => setEditing(p => ({ ...p, frontend_dev_id: id }))}
                    roles={['מפתח Fe', 'Fs', 'ראש צוות פיתוח']} />
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-600">הערכת שעות FE</label>
                    <input type="number" className="border rounded-lg px-3 py-2 text-sm"
                      value={merged.frontend_effort ?? ''}
                      onChange={(e) => changeEffort('frontend', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-600">זמן שנותר FE</label>
                    <input type="number" className="border rounded-lg px-3 py-2 text-sm"
                      value={merged.frontend_remaining ?? ''}
                      onChange={(e) => changeRemaining('frontend', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <CompleteButton done={sideValue('frontend') >= 100} onClick={() => commitSide('frontend', 100, true)} />
                  <SideProgressRow label="התקדמות FE" value={sideValue('frontend')} onChange={v => commitSide('frontend', v)} />
                </>
              )}
            </div>

            {/* Sprint span */}
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-600">משך המשימה בספרינטים</label>
              <input type="number" min={1} max={12} step={1} inputMode="numeric"
                className="border rounded-lg px-3 py-2 text-sm w-28"
                value={merged.sprint_span ?? 1}
                onKeyDown={(e) => { if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) e.preventDefault(); }}
                onChange={(e) => {
                  const n = Math.floor(Number(e.target.value));
                  setEditing(p => ({ ...p, sprint_span: Number.isFinite(n) && n >= 1 ? Math.min(12, n) : 1 }));
                }} />
              {(merged.sprint_span ?? 1) > 1 && (
                <span className="text-xs text-gray-400">הכרטיס יופיע זהה (אותו קישור ותוכן) ב-{merged.sprint_span} ספרינטים רצופים, החל מהספרינט שבו הוא נמצא.</span>
              )}
            </div>

            {/* US (Azure DevOps) */}
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-600">US (Azure DevOps)</label>
              {merged.us_link && /^https?:\/\//i.test(merged.us_link) ? (
                <div className="flex items-center gap-3">
                  <a href={merged.us_link} target="_blank" rel="noopener noreferrer"
                    className="text-sm font-medium text-blue-600 hover:underline border rounded-lg px-3 py-2 bg-blue-50/50">
                    US {merged.us_text} ↗
                  </a>
                  <button type="button" className="text-xs text-gray-400 hover:text-red-500"
                    onClick={() => setEditing(p => ({ ...p, us_link: null, us_text: null }))}>
                    הסר
                  </button>
                </div>
              ) : (
                <input type="text" dir="ltr" className="border rounded-lg px-3 py-2 text-sm"
                  placeholder="הדבק כאן קישור ל-Azure DevOps — יוצג רק המספר"
                  value={merged.us_text ?? ''}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    if (/^https?:\/\//i.test(v)) {
                      const m = v.match(/\/edit\/(\d+)/) ?? v.match(/(\d+)(?:[/?#]|$)/);
                      setEditing(p => ({ ...p, us_link: v, us_text: m ? m[1] : v }));
                    } else {
                      setEditing(p => ({ ...p, us_text: e.target.value || null }));
                    }
                  }} />
              )}
            </div>

            <button onClick={save} disabled={saving} className="bg-green-500 text-white text-sm px-4 py-2 rounded-lg hover:bg-green-600 w-fit">
              {saving ? 'שומר...' : 'שמור שדות פיתוח'}
            </button>
          </div>

        {/* Transfer buttons */}
        {applicableTransfers.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <ArrowRightLeft size={16} className="text-gray-400" />
              <span className="text-sm font-medium text-gray-600">העבר משימה</span>
            </div>
            <div className="flex gap-2 flex-wrap">
              {applicableTransfers.map((rule) => {
                const key = `${rule.toTeam}-${rule.toStatus}`;
                const busy = transferring === key;
                return (
                  <button
                    key={key}
                    onClick={() => transfer(rule)}
                    disabled={!!transferring}
                    className="text-sm px-4 py-2 rounded-lg border border-blue-300 text-blue-600 hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                  >
                    {busy && <span className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />}
                    {rule.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <hr />

        {/* External links */}
        <ExternalLinks taskId={task.id} links={task.links ?? []} onRefresh={load} />

        {duplicates.length > 0 && (
          <>
            <hr />
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Copy size={15} className="text-gray-400" />
                <span className="text-sm font-semibold text-gray-600">משימות מקושרות ({duplicates.length})</span>
              </div>
              <div className="flex flex-col gap-1">
                {duplicates.map((dup) => (
                  <button
                    key={dup.id}
                    onClick={() => openTask(dup.id, onUpdate)}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 text-right transition-colors border border-gray-100"
                  >
                    <span className="text-xs text-gray-400 font-mono shrink-0">#{dup.id}</span>
                    <span className="text-sm text-gray-700 flex-1 truncate">{dup.title}</span>
                    <span className="text-xs text-gray-400 shrink-0">{dup.status}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <hr />

        {/* Comments */}
        <CommentThread taskId={task.id} comments={task.comments ?? []} onRefresh={reloadTask} />
      </div>
      )}
      </div>
      </div>
      </div>
      {/* Unsaved changes confirmation */}
      {showUnsavedConfirm && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/30 rounded-xl" dir="rtl">
          <div className="bg-white rounded-2xl shadow-xl p-6 mx-6 flex flex-col gap-4 max-w-sm w-full">
            <div className="flex flex-col gap-1">
              <span className="text-base font-bold text-gray-800">שינויים שלא נשמרו</span>
              <span className="text-sm text-gray-500">יש שינויים שלא נשמרו. האם לצאת ללא שמירה?</span>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowUnsavedConfirm(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                המשך עריכה
              </button>
              <button
                onClick={() => { setShowUnsavedConfirm(false); setEditing({}); onClose(); }}
                className="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                צא ללא שמירה
              </button>
              <button
                onClick={async () => { setShowUnsavedConfirm(false); await save(); onClose(); }}
                disabled={saving}
                className="px-4 py-2 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
              >
                {saving ? 'שומר...' : 'שמור וצא'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Archive confirmation overlay */}
      {showArchiveConfirm && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/30 rounded-xl" dir="rtl">
          <div className="bg-white rounded-2xl shadow-xl p-6 mx-6 flex flex-col gap-4 max-w-sm w-full">
            <div className="flex flex-col gap-1">
              <span className="text-base font-bold text-gray-800">סיום וסגירת משימה</span>
              <span className="text-sm text-gray-500">המשימה תוסתר מהבורד ותועבר לארכיון. ניתן לצפות בה בארכיון בכל עת.</span>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowArchiveConfirm(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                ביטול
              </button>
              <button
                onClick={() => { setShowArchiveConfirm(false); archiveTask(); }}
                disabled={archiving}
                className="px-4 py-2 text-sm bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50"
              >
                {archiving ? 'מסיים...' : 'סיים וסגור'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation overlay */}
      {showDeleteConfirm && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/30 rounded-xl" dir="rtl">
          <div className="bg-white rounded-2xl shadow-xl p-6 mx-6 flex flex-col gap-4 max-w-sm w-full">
            <div className="flex flex-col gap-1">
              <span className="text-base font-bold text-gray-800">מחיקת משימה</span>
              <span className="text-sm text-gray-500">האם למחוק את המשימה? פעולה זו אינה ניתנת לביטול.</span>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                ביטול
              </button>
              <button
                onClick={() => { setShowDeleteConfirm(false); deleteTask(); }}
                disabled={deleting}
                className="px-4 py-2 text-sm bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50"
              >
                {deleting ? 'מוחק...' : 'מחק'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Spec Chat overlay */}
      {showAISpec && (
        <AISpecChat
          taskId={task.id}
          taskTitle={task.title}
          taskDescription={task.description ?? ''}
          onClose={() => setShowAISpec(false)}
        />
      )}
    </Modal>
  );
}
