'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { TeamBadge } from '@/components/ui/Badge';
import { ALL_TRANSFER_RULES, TEAM_LABELS } from '@/lib/constants';
import type { Task, Team, TaskStatus } from '@/lib/types';
import { CheckSquare, User, ArrowRightLeft, Code2, Layers, Snowflake, Link2, Check } from 'lucide-react';

const ClockIcon = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);
// AZURE-DEV-BTN (experimental, Dev board only) — remove this block + usages to revert
const AzureDevOpsIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M22 4.5v13.3l-5.3 4.2-8.2-3v3l-5.5-6.8 13.3 1.1V5.1L22 4.5zM17.3 5.4L9.5 2v2.9L2.8 7.3 2 16.7l4.4 1.5V8.9l10.9-3.5z"/>
  </svg>
);
import { useCurrentUser } from '@/lib/userContext';
import StageIcons from './StageIcons';
import { sideProgress, taskSides } from '@/lib/progress';
import { createAzureUs } from '@/lib/azureCreateUs'; // AZURE-DEV-BTN

interface TaskCardProps {
  task: Task;
  onClick: () => void;
  showTeam?: boolean;
  onTransfer?: (taskId: string, toTeam: Team, toStatus: TaskStatus) => void;
  showPlanned?: boolean;
  onUnplan?: () => void;
  showEffortEdit?: boolean;
  onEffortSaved?: () => void;
  showCopyLink?: boolean;
}

// Left-border accent per priority — the only "colour" on the card
const PRIORITY_BORDER: Record<string, string> = {
  Low:    'border-l-gray-200',
  Medium: 'border-l-blue-200',
  High:   'border-l-orange-300',
  Urgent: 'border-l-red-400',
};

const PRIORITY_LABEL: Record<string, string> = {
  Low: 'נמוך', Medium: 'בינוני', High: 'גבוה', Urgent: 'דחוף',
};

const PRIORITY_TEXT: Record<string, string> = {
  Low:    'text-gray-400',
  Medium: 'text-blue-400',
  High:   'text-orange-400',
  Urgent: 'text-red-500',
};

export default function TaskCard({ task, onClick, showTeam, onTransfer, showPlanned, onUnplan, showEffortEdit, onEffortSaved, showCopyLink }: TaskCardProps) {
  const [linkCopied, setLinkCopied] = useState(false);
  const copyLink = async () => {
    const url = `${window.location.origin}/?task=${task.mirror_of ?? task.id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1500);
  };
  const { user } = useCurrentUser();
  const pathname = usePathname();
  const onDevBoard = !!pathname?.startsWith('/dev'); // AZURE-DEV-BTN
  const hasAzureLink = !!task.us_link && /^https?:\/\//i.test(task.us_link);
  const isUnread   = !!user && Array.isArray(task.unread_for) && task.unread_for.includes(user.id);
  const isPlanned  = !!showPlanned && !!task.sprint_plan && task.responsible_team !== 'Development';

  // Effort inline edit state
  const [effortOpen, setEffortOpen] = useState(false);
  const [beVal,      setBeVal]      = useState<string>('');
  const [feVal,      setFeVal]      = useState<string>('');
  const [beRem,      setBeRem]      = useState<string>('');
  const [feRem,      setFeRem]      = useState<string>('');
  const [effortSaving, setEffortSaving] = useState(false);
  const effortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!effortOpen) return;
    setBeVal(task.backend_effort    != null ? String(task.backend_effort)    : '');
    setFeVal(task.frontend_effort   != null ? String(task.frontend_effort)   : '');
    setBeRem(task.backend_remaining != null ? String(task.backend_remaining) : '');
    setFeRem(task.frontend_remaining != null ? String(task.frontend_remaining) : '');
    const handler = (e: MouseEvent) => {
      if (effortRef.current && !effortRef.current.contains(e.target as Node)) setEffortOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [effortOpen, task.backend_effort, task.frontend_effort, task.backend_remaining, task.frontend_remaining]);

  // Estimate change keeps the current progress %, so remaining = estimate × (1 − progress)
  const remFor = (v: string, side: 'backend' | 'frontend') => {
    const n = Number(v);
    if (v === '' || !(n > 0)) return '';
    return String(Math.round(n * (1 - sideProgress(task, side) / 100) * 10) / 10);
  };
  const changeBeEstimate = (v: string) => { setBeRem(remFor(v, 'backend'));  setBeVal(v); };
  const changeFeEstimate = (v: string) => { setFeRem(remFor(v, 'frontend')); setFeVal(v); };

  const saveEffort = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setEffortSaving(true);
    await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        backend_effort:     beVal !== '' ? Number(beVal) : null,
        frontend_effort:    feVal !== '' ? Number(feVal) : null,
        backend_remaining:  beRem !== '' ? Number(beRem) : null,
        frontend_remaining: feRem !== '' ? Number(feRem) : null,
      }),
    });
    setEffortSaving(false);
    setEffortOpen(false);
    onEffortSaved?.();
  };

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { task },
    disabled: !!task.mirror_of,
  });

  // Track card dimensions for SVG progress border (dev tasks only)
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cardDims, setCardDims] = useState({ w: 240, h: 120 });
  const setRefs = useCallback((el: HTMLDivElement | null) => {
    (containerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
    setNodeRef(el);
  }, [setNodeRef]);

  const isDevTask = task.responsible_team === 'Development';

  useEffect(() => {
    if (!isDevTask) return;
    const el = containerRef.current;
    if (!el) return;
    const update = () => setCardDims({ w: el.offsetWidth, h: el.offsetHeight });
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, [isDevTask]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const menuRef = useRef<HTMLDivElement>(null);
  const btnRef  = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      const inBtn  = btnRef.current?.contains(target);
      const inMenu = menuRef.current?.contains(target);
      if (!inBtn && !inMenu) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  const openMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (menuOpen) { setMenuOpen(false); return; }
    const rect = btnRef.current!.getBoundingClientRect();
    setMenuPos({ top: rect.bottom + window.scrollY + 4, left: rect.left + window.scrollX });
    setMenuOpen(true);
  };

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const transferOptions = onTransfer
    ? ALL_TRANSFER_RULES.filter(r => r.fromTeam === task.responsible_team)
    : [];

  const hasDevInfo = isDevTask && (task.backend_dev_id || task.frontend_dev_id || task.backend_effort || task.frontend_effort);

  // SVG progress border: the left edge is the spec/design indicator; the other three
  // edges show progress — Back-end along the bottom, Front-end along the top.
  // With a single side, that side gets the whole border.
  const sides = taskSides(task);
  const beP = sideProgress(task, 'backend');
  const feP = sideProgress(task, 'frontend');
  const bw = cardDims.w, bh = cardDims.h;
  const wLen = bw - 2, hLen = bh - 2;
  const midY = bh / 2;
  const borderSegs: { key: string; d: string; len: number; pct: number }[] = [];
  if (sides.be && sides.fe) {
    const len = wLen + hLen / 2;
    borderSegs.push({ key: 'be', d: `M 1 ${bh - 1} L ${bw - 1} ${bh - 1} L ${bw - 1} ${midY}`, len, pct: beP });
    borderSegs.push({ key: 'fe', d: `M 1 1 L ${bw - 1} 1 L ${bw - 1} ${midY}`, len, pct: feP });
  } else if (sides.fe) {
    borderSegs.push({ key: 'fe', d: `M 1 1 L ${bw - 1} 1 L ${bw - 1} ${bh - 1} L 1 ${bh - 1}`, len: 2 * wLen + hLen, pct: feP });
  } else {
    borderSegs.push({ key: 'be', d: `M 1 ${bh - 1} L ${bw - 1} ${bh - 1} L ${bw - 1} 1 L 1 1`, len: 2 * wLen + hLen, pct: beP });
  }

  // Planned (not-yet-dev) card — compact special styling
  if (isPlanned) {
    const TEAM_HE: Record<string, string> = { Specification: 'אפיון', Design: 'UIX', QA: 'QA' };
    return (
      <div
        ref={setRefs}
        style={style}
        {...attributes}
        {...listeners}
        onClick={onClick}
        className="relative rounded-lg border border-dashed border-purple-300 bg-purple-50/40 px-3 py-2 shadow-sm select-none cursor-grab active:cursor-grabbing hover:shadow-md transition-all duration-150"
      >
        <div className="flex items-start justify-between gap-1 mb-1">
          <p className="text-[10px] text-purple-500 font-medium">
            משימה שטרם מוכנה לפיתוח · נמצאת בצוות {TEAM_HE[task.responsible_team] ?? task.responsible_team}
          </p>
          {onUnplan && (
            <button
              onClick={e => { e.stopPropagation(); onUnplan(); }}
              title="הסר מהספרינט"
              className="shrink-0 p-0.5 text-purple-300 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="2" y1="2" x2="10" y2="10"/><line x1="10" y1="2" x2="2" y2="10"/>
              </svg>
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-gray-400 font-mono shrink-0">#{task.id}</span>
          <p className="text-sm font-medium text-gray-700 line-clamp-2 leading-snug">{task.title || <span className="text-gray-400 italic">ללא כותרת</span>}</p>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          {(task.backend_effort || task.frontend_effort) && (
            <div className="flex flex-col gap-0.5 flex-1">
              {task.backend_effort ? (
                <div className="flex items-center gap-1 text-[11px] text-purple-500">
                  <Code2 size={10} className="shrink-0 text-purple-400" />
                  <span>Backend · {task.backend_effort}h</span>
                </div>
              ) : null}
              {task.frontend_effort ? (
                <div className="flex items-center gap-1 text-[11px] text-purple-500">
                  <Layers size={10} className="shrink-0 text-purple-400" />
                  <span>Frontend · {task.frontend_effort}h</span>
                </div>
              ) : null}
            </div>
          )}
          {showEffortEdit && (
            <div className="relative shrink-0" ref={effortRef}>
              <button
                onClick={e => { e.stopPropagation(); setEffortOpen(v => !v); }}
                title="הערכת שעות"
                className="p-0.5 rounded text-purple-300 hover:text-purple-600 hover:bg-purple-100 transition-colors"
              >
                <ClockIcon size={12} />
              </button>
              {effortOpen && (
                <div
                  className="absolute bottom-full left-0 mb-1 bg-white border border-gray-200 rounded-xl shadow-lg p-3 z-50 min-w-[160px]"
                  onClick={e => e.stopPropagation()}
                >
                  <p className="text-[11px] font-semibold text-gray-500 mb-2">הערכת שעות</p>
                  <div className="flex flex-col gap-1.5">
                    <div className="grid grid-cols-[auto_4rem_4rem] gap-1.5 items-center text-[10px] text-gray-400">
                      <span />
                      <span className="text-center">הערכה</span>
                      <span className="text-center">נותר</span>
                    </div>
                    <label className="grid grid-cols-[auto_4rem_4rem] gap-1.5 items-center text-[11px] text-gray-600">
                      <span className="flex items-center gap-1.5"><Code2 size={10} className="text-gray-400 shrink-0" />BE</span>
                      <input
                        type="number" min="0" step="0.5"
                        value={beVal}
                        onChange={e => changeBeEstimate(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-purple-400"
                      />
                      <input
                        type="number" min="0" step="0.5"
                        value={beRem}
                        onChange={e => setBeRem(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-purple-400"
                      />
                    </label>
                    <label className="grid grid-cols-[auto_4rem_4rem] gap-1.5 items-center text-[11px] text-gray-600">
                      <span className="flex items-center gap-1.5"><Layers size={10} className="text-gray-400 shrink-0" />FE</span>
                      <input
                        type="number" min="0" step="0.5"
                        value={feVal}
                        onChange={e => changeFeEstimate(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-purple-400"
                      />
                      <input
                        type="number" min="0" step="0.5"
                        value={feRem}
                        onChange={e => setFeRem(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-purple-400"
                      />
                    </label>
                  </div>
                  <button
                    onClick={saveEffort}
                    disabled={effortSaving}
                    className="mt-2 w-full bg-purple-500 text-white text-[11px] font-medium rounded-lg py-1 hover:bg-purple-600 disabled:opacity-50 transition-colors"
                  >
                    {effortSaving ? 'שומר...' : 'שמור'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setRefs}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className={`
        relative rounded-lg border-l-[3px]
        ${isUnread ? 'bg-blue-50/40' : 'bg-white'}
        ${isDevTask ? '' : `border ${isUnread ? 'border-blue-300' : 'border-gray-100'}`}
        ${task.is_spec_locked && task.is_design_locked ? 'border-l-green-400' : (PRIORITY_BORDER[task.priority] ?? 'border-l-gray-200')}
        shadow-sm hover:shadow-md hover:-translate-y-px
        transition-all duration-150 select-none group cursor-grab active:cursor-grabbing
      `}
    >
      {/* SVG progress border — dev tasks only */}
      {isDevTask && (
        <svg
          className="absolute inset-0 pointer-events-none"
          width="100%" height="100%"
          style={{ overflow: 'visible' }}
          aria-hidden
        >
          {borderSegs.map(seg => (
            <g key={seg.key}>
              <path d={seg.d} fill="none" stroke="#e5e7eb" strokeWidth="1.5" />
              {seg.pct > 0 && (
                <path
                  d={seg.d}
                  fill="none"
                  stroke="#4ade80"
                  strokeWidth="1.5"
                  strokeDasharray={seg.len}
                  strokeDashoffset={seg.len - (seg.pct / 100) * seg.len}
                />
              )}
            </g>
          ))}
        </svg>
      )}

      {isUnread && (
        <span className="absolute top-2 left-2 w-2 h-2 rounded-full bg-blue-500 pointer-events-none" />
      )}
      {!!task.is_frozen && (
        <div className={`absolute pointer-events-none ${isUnread ? 'top-2 left-5' : 'top-2 left-2'}`}>
          <Snowflake size={18} className="text-blue-400" />
        </div>
      )}
      {!!task.is_spec_locked && !!task.is_design_locked && (
        <div className="absolute bottom-2 left-2 pointer-events-none">
          <CheckSquare size={16} className="text-green-500" title="אפיון ועיצוב סגורים" />
        </div>
      )}
      <div className="flex items-start gap-1 px-3 py-2.5">
        {/* Main content */}
        <div className="flex-1 min-w-0">

          {/* Top meta row: ID · priority · checkmark  ····  flags (physical left) */}
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="text-[11px] text-gray-300 font-mono">#{task.id}</span>
            <span className={`
              ${task.priority === 'Urgent' ? 'text-xs font-bold' : task.priority === 'High' ? 'text-[11px] font-semibold' : 'text-[11px] font-medium'}
              ${PRIORITY_TEXT[task.priority] ?? 'text-gray-400'}
            `}>
              {PRIORITY_LABEL[task.priority]}
            </span>
            {/* AZURE-DEV-BTN */}
            {onDevBoard && (hasAzureLink ? (
              <button
                type="button"
                title="משימות ב-Azure DevOps"
                aria-label="משימות ב-Azure DevOps"
                onClick={() => { sessionStorage.setItem('pm-open-azure', task.id); }} // bubbles to the card click → opens the task modal on the Azure tasks view
                className="inline-flex items-center justify-center text-[#0078d4] hover:text-[#005a9e] hover:bg-blue-50 rounded p-0.5"
              >
                <AzureDevOpsIcon />
              </button>
            ) : (
              <button
                type="button"
                title="פתיחת טיקט"
                aria-label="פתיחת טיקט"
                onClick={e => { e.stopPropagation(); createAzureUs(task.id, task.title); }}
                onPointerDown={e => e.stopPropagation()}
                className="inline-flex items-center justify-center text-gray-400 hover:text-[#0078d4] hover:bg-blue-50 rounded p-0.5"
              >
                <AzureDevOpsIcon />
              </button>
            ))}
            {showCopyLink && (
              <button
                type="button"
                title="העתק קישור למשימה"
                aria-label="העתק קישור למשימה"
                onClick={e => { e.stopPropagation(); copyLink(); }}
                onPointerDown={e => e.stopPropagation()}
                className={`inline-flex items-center justify-center rounded p-0.5 ${linkCopied ? 'text-green-600' : 'text-gray-300 hover:text-gray-600 hover:bg-gray-100 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
              >
                {linkCopied ? <Check size={13} /> : <Link2 size={13} />}
              </button>
            )}
            {/* flags pushed to the physical left edge */}
            {task.flag > 0 && (
              <span className="mr-auto text-xs leading-none" title={task.flag === 1 ? 'ספרינט קרוב' : 'דחיפות גבוהה'}>
                {task.flag === 1 ? '🚩' : '🚩🚩'}
              </span>
            )}
          </div>

          {/* Title */}
          <p className={`text-sm line-clamp-2 leading-snug ${isUnread ? 'font-bold text-gray-900' : 'font-medium text-gray-800'}`}>
            {task.title}
          </p>
          {(task.sprint_span ?? 1) > 1 && (
            <span className={`inline-block mt-1 text-[10px] font-medium px-1.5 py-0.5 rounded ${task.mirror_of ? 'bg-violet-100 text-violet-700' : 'bg-violet-50 text-violet-600'}`}
              title="משימה מרובת ספרינטים — אותו כרטיס מוצג בכל הספרינטים">
              ↻ {task.mirror_of ? 'המשך · ' : ''}{task.sprint_span} ספרינטים
            </span>
          )}

          {/* Stage icons: tests · DEV · PP · P (always shown) */}
          <StageIcons task={task} className="mt-1.5" />

          {/* US (Azure DevOps) */}
          {(task.us_text || task.us_link) && (
            task.us_link && /^https?:\/\//i.test(task.us_link) ? (
              <a
                href={task.us_link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={e => e.stopPropagation()}
                onPointerDown={e => e.stopPropagation()}
                className="inline-block mt-1 text-[10px] font-medium text-blue-600 hover:underline"
              >
                US {task.us_text ?? ''} ↗
              </a>
            ) : (
              <span className="inline-block mt-1 text-[10px] font-medium text-gray-500">US {task.us_text}</span>
            )
          )}

          {/* Team badge (master view) */}
          {showTeam && (
            <div className="flex flex-wrap gap-1 mt-2">
              <TeamBadge team={task.responsible_team} />
            </div>
          )}

          {/* Dev assignees */}
          {hasDevInfo && (
            <div className="mt-2 flex flex-col gap-0.5">
              {task.backend_dev_name && (
                <div className={`flex items-center gap-1 text-[11px] ${!task.backend_effort ? 'text-red-500' : 'text-gray-500'}`}>
                  <Code2 size={10} className={`flex-shrink-0 ${!task.backend_effort ? 'text-red-400' : 'text-gray-400'}`} />
                  <span className="truncate">
                    {task.backend_dev_name}
                    {task.backend_effort ? <span className="text-gray-400 ml-1">· {task.backend_effort}h</span> : null}
                  </span>
                </div>
              )}
              {task.frontend_dev_name && (
                <div className={`flex items-center gap-1 text-[11px] ${!task.frontend_effort ? 'text-red-500' : 'text-gray-500'}`}>
                  <Layers size={10} className={`flex-shrink-0 ${!task.frontend_effort ? 'text-red-400' : 'text-gray-400'}`} />
                  <span className="truncate">
                    {task.frontend_dev_name}
                    {task.frontend_effort ? <span className="text-gray-400 ml-1">· {task.frontend_effort}h</span> : null}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Assignee (non-dev) */}
          {!hasDevInfo && task.assignee_name && (
            <div className="flex items-center gap-1 mt-2 text-[11px] text-gray-400">
              <User size={10} className="flex-shrink-0" />
              {task.assignee_name}
            </div>
          )}

          {/* Effort inline edit button */}
          {showEffortEdit && (
            <div className="relative mt-1.5" ref={effortRef}>
              <button
                onClick={e => { e.stopPropagation(); setEffortOpen(v => !v); }}
                title="הערכת שעות"
                className={`flex items-center gap-1 text-[11px] rounded px-1.5 py-0.5 transition-colors ${
                  (task.backend_effort || task.frontend_effort)
                    ? 'text-blue-500 bg-blue-50 hover:bg-blue-100'
                    : 'text-gray-300 hover:text-gray-500 hover:bg-gray-100 opacity-0 group-hover:opacity-100'
                }`}
              >
                <ClockIcon size={10} />
                {(task.backend_effort || task.frontend_effort)
                  ? `${(task.backend_effort ?? 0) + (task.frontend_effort ?? 0)}h`
                  : 'שעות'}
              </button>
              {effortOpen && (
                <div
                  className="absolute bottom-full left-0 mb-1 bg-white border border-gray-200 rounded-xl shadow-lg p-3 z-50 min-w-[160px]"
                  onClick={e => e.stopPropagation()}
                >
                  <p className="text-[11px] font-semibold text-gray-500 mb-2">הערכת שעות</p>
                  <div className="flex flex-col gap-1.5">
                    <div className="grid grid-cols-[auto_4rem_4rem] gap-1.5 items-center text-[10px] text-gray-400">
                      <span />
                      <span className="text-center">הערכה</span>
                      <span className="text-center">נותר</span>
                    </div>
                    <label className="grid grid-cols-[auto_4rem_4rem] gap-1.5 items-center text-[11px] text-gray-600">
                      <span className="flex items-center gap-1.5"><Code2 size={10} className="text-gray-400 shrink-0" />BE</span>
                      <input
                        type="number" min="0" step="0.5"
                        value={beVal}
                        onChange={e => changeBeEstimate(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-blue-400"
                      />
                      <input
                        type="number" min="0" step="0.5"
                        value={beRem}
                        onChange={e => setBeRem(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-blue-400"
                      />
                    </label>
                    <label className="grid grid-cols-[auto_4rem_4rem] gap-1.5 items-center text-[11px] text-gray-600">
                      <span className="flex items-center gap-1.5"><Layers size={10} className="text-gray-400 shrink-0" />FE</span>
                      <input
                        type="number" min="0" step="0.5"
                        value={feVal}
                        onChange={e => changeFeEstimate(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-blue-400"
                      />
                      <input
                        type="number" min="0" step="0.5"
                        value={feRem}
                        onChange={e => setFeRem(e.target.value)}
                        placeholder="שעות"
                        className="border border-gray-200 rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-blue-400"
                      />
                    </label>
                  </div>
                  <button
                    onClick={saveEffort}
                    disabled={effortSaving}
                    className="mt-2 w-full bg-blue-500 text-white text-[11px] font-medium rounded-lg py-1 hover:bg-blue-600 disabled:opacity-50 transition-colors"
                  >
                    {effortSaving ? 'שומר...' : 'שמור'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Transfer button */}
        {transferOptions.length > 0 && (
          <div className="flex-shrink-0">
            <button
              ref={btnRef}
              onClick={openMenu}
              className={`p-1.5 rounded-md transition-colors ${
                menuOpen
                  ? 'bg-slate-100 text-slate-600'
                  : 'text-gray-200 hover:text-slate-500 hover:bg-slate-50 opacity-0 group-hover:opacity-100'
              }`}
              title="העבר לצוות אחר"
            >
              <ArrowRightLeft size={13} />
            </button>

            {menuOpen && typeof window !== 'undefined' && createPortal(
              <div
                ref={menuRef}
                style={{ position: 'absolute', top: menuPos.top, left: menuPos.left, zIndex: 9999 }}
                className="bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-[130px]"
              >
                <p className="text-[11px] font-semibold text-gray-400 px-3 py-1.5 border-b">העבר ל...</p>
                {transferOptions.map(rule => (
                  <button
                    key={rule.toTeam}
                    onClick={e => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onTransfer!(task.id, rule.toTeam, rule.toStatus);
                    }}
                    className="w-full text-right px-3 py-2 text-sm text-gray-700 hover:bg-slate-50 hover:text-slate-800 flex items-center gap-2"
                  >
                    <span className="flex-1">{TEAM_LABELS[rule.toTeam]}</span>
                    <ArrowRightLeft size={11} className="text-gray-300" />
                  </button>
                ))}
              </div>,
              document.body
            )}
          </div>
        )}
      </div>
    </div>
  );
}
