'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import type { Task } from '@/lib/types';
import { downloadAzureCsv } from '@/lib/azureExport';

interface Props {
  tasks: Task[];
  sprintName: string;
  onClose: () => void;
}

export default function AzureCsvModal({ tasks, sprintName, onClose }: Props) {
  const [iterationPath, setIterationPath] = useState('');
  const [loading, setLoading] = useState(false);

  const handleExport = async () => {
    if (!iterationPath.trim()) return;
    setLoading(true);
    const safeName = sprintName.replace(/[\\/:*?"<>|]/g, '-');
    await downloadAzureCsv(tasks, iterationPath.trim(), `azure-${safeName}.csv`);
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md"
        dir="rtl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="font-bold text-gray-800 text-base">יצוא ל-Azure DevOps</h2>
            <p className="text-xs text-gray-500 mt-0.5">{sprintName} · {tasks.length} משימות</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg">
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-gray-700">Iteration Path</label>
            <input
              autoFocus
              type="text"
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 text-left"
              dir="ltr"
              placeholder="MOD-Sapakim\ספרינט 120 - 16.8.26 - 02.8.26"
              value={iterationPath}
              onChange={e => setIterationPath(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleExport()}
            />
            <p className="text-xs text-gray-400">הערך יוכנס לכל המשימות בשדה Iteration Path</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50 rounded-b-2xl">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-500 hover:bg-gray-100 rounded-lg">
            ביטול
          </button>
          <button
            onClick={handleExport}
            disabled={!iterationPath.trim() || loading}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-blue-500 hover:bg-blue-600 text-white rounded-lg disabled:opacity-40"
          >
            {loading
              ? <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>}
            {loading ? 'מכין...' : 'הורד CSV'}
          </button>
        </div>
      </div>
    </div>
  );
}
