'use client';

import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import TaskCard from './TaskCard';
import { STATUS_LABELS } from '@/lib/constants';
import type { Task, Team, TaskStatus } from '@/lib/types';
import { Plus, Download } from 'lucide-react';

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
}

export default function Column({ status, tasks, onTaskClick, onAddTask, onPlanTask, onDownload, onAzureExport, showTeam, showPlanned, onUnplanTask, accentClass, customLabel, onTransfer }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div className="flex flex-col min-w-[240px] w-64 flex-shrink-0">
      {/* Column header — white, thin coloured top border */}
      <div className={`flex items-center justify-between px-3 py-2.5 bg-white rounded-t-xl border border-b-0 border-gray-200 border-t-2 ${accentClass ?? 'border-t-slate-300'}`}>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-gray-700">{customLabel ?? STATUS_LABELS[status]}</span>
          {tasks.length > 0 && (
            <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full font-medium tabular-nums">
              {tasks.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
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
              onClick={() => onTaskClick(task.id)}
              showTeam={showTeam}
              showPlanned={showPlanned}
              onUnplan={onUnplanTask ? () => onUnplanTask(task.id) : undefined}
              onTransfer={onTransfer}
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
