'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Task } from '@/lib/types';

interface ManagementTaskCardProps {
  task: Task;
  onClick: () => void;
  onTransferred: () => void;
}

const TRANSFERS = [
  { label: 'העבר לאיפיון',  team: 'Specification', status: 'Awaiting Spec' },
  { label: 'העבר לעיצוב',  team: 'Design',         status: 'Awaiting UX'   },
  { label: 'העבר לפיתוח',  team: 'Development',    status: 'Awaiting Dev'  },
] as const;

export default function ManagementTaskCard({ task, onClick, onTransferred }: ManagementTaskCardProps) {
  const [transferring, setTransferring] = useState<string | null>(null);

  const transfer = async (team: string, status: string) => {
    setTransferring(team);
    await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ responsible_team: team, status }),
    });
    setTransferring(null);
    onTransferred();
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 border-l-4 border-l-indigo-400 p-3 flex flex-col gap-2 shadow-sm hover:shadow-md transition-shadow cursor-pointer">
      {/* Title */}
      <div className="text-sm font-semibold text-gray-800 leading-snug" onClick={onClick}>
        {task.title}
      </div>

      {/* Description */}
      {task.description && (
        <div
          className="text-xs text-gray-500 line-clamp-2 leading-relaxed"
          onClick={onClick}
          dangerouslySetInnerHTML={{ __html: task.description }}
        />
      )}

      {/* Transfer buttons */}
      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-gray-100">
        {TRANSFERS.map(({ label, team, status }) => (
          <button
            key={team}
            onClick={(e) => { e.stopPropagation(); transfer(team, status); }}
            disabled={!!transferring}
            className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50 transition-colors"
          >
            {transferring === team
              ? <Loader2 size={10} className="animate-spin" />
              : null}
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
