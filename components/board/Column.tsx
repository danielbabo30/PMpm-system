'use client';

import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import TaskCard from './TaskCard';
import { STATUS_LABELS } from '@/lib/constants';
import type { Task, Team, TaskStatus } from '@/lib/types';
import { Plus, Download } from 'lucide-react';
import { createAzureUsForTasks } from '@/lib/azureCreateUs'; // AZURE-DEV-BTN

const AZURE_SPRINT_COLUMNS = ['Current Sprint', 'Next Sprint', 'Sprint After Next']; // AZURE-DEV-BTN

interface ColumnProps {
  status: TaskStatus;
  tasks: Task[];
  onTaskClick: (id: string) => void;
  onAddTask?: () => void;
  onPlanTask?: () => void;
  onDownload?: () => void;
  onAzureExport?: () => void;
  showTeam?: boolean;
  showPlanned?: boolean;
  onUnplanTask?: (taskId: string) => void;
  accentClass?: string;
  customLabel?: string;
  onTransfer?: (taskId: string, toTeam: Team, toStatus: TaskStatus) => void;
  showEffortEdit?: boolean;
  onEffortSaved?: () => void;
  showCopyLink?: boolean;
}

export default function Column({ status, tasks, onTaskClick, onAddTask, onPlanTask, onDownload, onAzureExport, showTeam, showPlanned, onUnplanTask, accentClass, customLabel, onTransfer, showEffortEdit, onEffortSaved, showCopyLink }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div className="flex flex-col min-w-[240px] w-64 flex-shrink-0">
      {/* Column header — white, thin coloured top border */}
      <div className={`flex items-center justify-between px-3 py-2.5 bg-white rounded-t-xl border border-b-0 border-gray-200 border-t-2 ${accentClass ?? 'border-t-slate-300'}`}>
        <div className="flex items-center gap-2">
          <div className="flex flex-col">
            {status === 'Current Sprint' && (
              <span className="text-[10px] leading-none font-semibold text-emerald-600 mb-0.5">● ספרינט נוכחי</span>
            )}
            <span className={`text-sm font-semibold ${status === 'Current Sprint' ? 'text-emerald-700' : 'text-gray-700'}`}>{customLabel ?? STATUS_LABELS[status]}</span>
          </div>
          {tasks.length > 0 && (
            <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full font-medium tabular-nums">
              {tasks.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {/* AZURE-DEV-BTN */}
          {AZURE_SPRINT_COLUMNS.includes(status) && tasks.length > 0 && (
            <button
              onClick={() => createAzureUsForTasks(tasks, customLabel ?? STATUS_LABELS[status])}
              title="פתיחת טיקטים לכל המשימות בספרינט"
              aria-label="פתיחת טיקטים לכל המשימות בספרינט"
              className="p-0.5 text-[#0078d4] hover:text-[#005a9e] hover:bg-blue-50 rounded transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M22 4.5v13.3l-5.3 4.2-8.2-3v3l-5.5-6.8 13.3 1.1V5.1L22 4.5zM17.3 5.4L9.5 2v2.9L2.8 7.3 2 16.7l4.4 1.5V8.9l10.9-3.5z"/>
              </svg>
            </button>
          )}
          {onAzureExport && (
            <button
              onClick={onAzureExport}
              title="יצוא ל-Azure DevOps"
              className="p-0.5 text-gray-300 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="3" x2="12" y2="21"/>
                <polyline points="8 8 4 12 8 16"/>
                <polyline points="16 8 20 12 16 16"/>
              </svg>
            </button>
          )}
          {onDownload && (
            <button
              onClick={onDownload}
              title="הורד אקסל"
              className="p-0.5 text-gray-300 hover:text-green-600 hover:bg-green-50 rounded transition-colors"
            >
              <Download size={14} />
            </button>
          )}
          {onPlanTask && (
            <button
              onClick={onPlanTask}
              title="תכנן משימה קיימת לספרינט"
              className="p-0.5 text-gray-300 hover:text-purple-500 hover:bg-purple-50 rounded transition-colors"
            >
              {/* clipboard-list icon */}
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="2" width="10" height="12" rx="1.5"/>
                <path d="M6 2a2 2 0 0 1 4 0"/>
                <line x1="5.5" y1="7" x2="10.5" y2="7"/>
                <line x1="5.5" y1="10" x2="8.5" y2="10"/>
              </svg>
            </button>
          )}
          {onAddTask && (
            <button
              onClick={onAddTask}
              className="p-0.5 text-gray-300 hover:text-gray-500 hover:bg-gray-100 rounded transition-colors"
            >
              <Plus size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Drop zone */}
      <div
        ref={setNodeRef}
        className={`min-h-[80px] max-h-[50vh] overflow-y-auto flex flex-col gap-2 p-2 rounded-b-xl border border-t-0 border-gray-200 transition-colors ${
          isOver ? 'bg-blue-50 border-blue-300 border-t-0' : 'bg-white'
        }`}
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onClick={() => onTaskClick(task.mirror_of ?? task.id)}
              showTeam={showTeam}
              showPlanned={showPlanned}
              onUnplan={onUnplanTask && !task.mirror_of ? () => onUnplanTask(task.id) : undefined}
              onTransfer={task.mirror_of ? undefined : onTransfer}
              showEffortEdit={showEffortEdit && !task.mirror_of}
              onEffortSaved={onEffortSaved}
              showCopyLink={showCopyLink}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="flex-1 flex items-center justify-center text-xs text-gray-300 py-6 select-none">
            ריק
          </div>
        )}
      </div>
    </div>
  );
}
