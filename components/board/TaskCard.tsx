'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { TeamBadge } from '@/components/ui/Badge';
import { ALL_TRANSFER_RULES, TEAM_LABELS } from '@/lib/constants';
import type { Task, Team, TaskStatus } from '@/lib/types';
import { CheckSquare, User, ArrowRightLeft, Code2, Layers, Snowflake } from 'lucide-react';
import { useCurrentUser } from '@/lib/userContext';

interface TaskCardProps {
  task: Task;
  onClick: () => void;
  showTeam?: boolean;
  onTransfer?: (taskId: string, toTeam: Team, toStatus: TaskStatus) => void;
  showPlanned?: boolean;
  onUnplan?: () => void;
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

export default function TaskCard({ task, onClick, showTeam, onTransfer, showPlanned, onUnplan }: TaskCardProps) {
  const { user } = useCurrentUser();
  const isUnread   = !!user && Array.isArray(task.unread_for) && task.unread_for.includes(user.id);
  const isPlanned  = !!showPlanned && !!task.sprint_plan && task.responsible_team !== 'Development';

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { task },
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
  const progress  = task.progress ?? 0;

  // SVG progress border calculation
  const svgPath  = `M 1 ${cardDims.h - 1} L ${cardDims.w - 1} ${cardDims.h - 1} L ${cardDims.w - 1} 1 L 1 1`;
  const pathLen  = 2 * (cardDims.w - 2) + (cardDims.h - 2);
  const drawnLen = (progress / 100) * pathLen;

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
          <p className="text-sm font-medium text-gray-700 line-clamp-2 leading-snug">{task.title}</p>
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
          {/* Gray background — full 3 sides */}
          <path d={svgPath} fill="none" stroke="#e5e7eb" strokeWidth="1.5" />
          {/* Green progress fill */}
          {progress > 0 && (
            <path
              d={svgPath}
              fill="none"
              stroke="#4ade80"
              strokeWidth="1.5"
              strokeDasharray={pathLen}
              strokeDashoffset={pathLen - drawnLen}
            />
          )}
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
            {!!task.tests_passed && (
              <CheckSquare size={11} className="text-emerald-400" />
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
