'use client';

import { useState, useEffect, useMemo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { FEATURES } from '@/lib/types';
import type { TaskStatus } from '@/lib/types';
import { STATUS_LABELS } from '@/lib/constants';
import { useTaskModal } from '@/lib/taskModalContext';

interface FeatureTask {
  id: string;
  title: string;
  status: string;
  responsible_team: string;
  is_archived: number;
  features: string[];
}

const NO_FEATURE = 'ללא פיצ׳ר';
const ARCHIVED_KEY = '__archived__';

function statusLabel(key: string): string {
  if (key === ARCHIVED_KEY) return 'בארכיון';
  return STATUS_LABELS[key as TaskStatus] ?? key;
}

export default function FeatureDashboard() {
  const { openTask } = useTaskModal();
  const [tasks, setTasks]       = useState<FeatureTask[]>([]);
  const [loading, setLoading]   = useState(true);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/archive/features')
      .then(r => r.json())
      .then(d => setTasks(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  const groups = useMemo(() => {
    const names = [...FEATURES, NO_FEATURE];
    return names.map(name => {
      const list = tasks.filter(t =>
        name === NO_FEATURE ? t.features.length === 0 : t.features.includes(name),
      );
      const byStatus = new Map<string, FeatureTask[]>();
      for (const t of list) {
        const key = t.is_archived ? ARCHIVED_KEY : t.status;
        if (!byStatus.has(key)) byStatus.set(key, []);
        byStatus.get(key)!.push(t);
      }
      return { name, list, byStatus };
    });
  }, [tasks]);

  return (
    <div className="mt-8" dir="rtl">
      <h2 className="text-lg font-bold text-gray-800 mb-1">דשבורד פיצ׳רים</h2>
      <p className="text-sm text-gray-500 mb-4">כמות משימות לכל פיצ׳ר לפי סטטוס. לחץ על פיצ׳ר כדי לראות את המשימות.</p>

      {loading ? (
        <div className="text-center text-gray-400 py-8">טוען...</div>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map(({ name, list, byStatus }) => {
            const isOpen = openGroup === name;
            return (
              <div key={name} className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <button
                  onClick={() => setOpenGroup(isOpen ? null : name)}
                  className="w-full flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors text-right"
                >
                  {isOpen ? <ChevronDown size={16} className="text-gray-400" /> : <ChevronRight size={16} className="text-gray-400" />}
                  <span className="font-semibold text-gray-800">{name}</span>
                  <span className="text-xs bg-blue-50 text-blue-600 font-semibold px-2.5 py-0.5 rounded-full">
                    {list.length} משימות
                  </span>
                  <div className="flex flex-wrap gap-1.5 mr-auto">
                    {Array.from(byStatus.entries()).map(([key, items]) => (
                      <span
                        key={key}
                        className={`text-[11px] px-2 py-0.5 rounded-full ${
                          key === ARCHIVED_KEY ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {statusLabel(key)} · {items.length}
                      </span>
                    ))}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t divide-y divide-gray-50">
                    {list.length === 0 && (
                      <p className="text-sm text-gray-400 text-center py-4">אין משימות</p>
                    )}
                    {Array.from(byStatus.entries()).map(([key, items]) => (
                      <div key={key} className="px-5 py-3">
                        <p className="text-xs font-semibold text-gray-500 mb-1.5">
                          {statusLabel(key)} ({items.length})
                        </p>
                        <div className="flex flex-col">
                          {items.map(t => (
                            <button
                              key={t.id}
                              onClick={() => openTask(t.id, () => {})}
                              className="flex items-center gap-2 text-right py-1 hover:text-blue-600"
                            >
                              <span className="text-xs text-gray-400 shrink-0">#{t.id}</span>
                              <span className="text-sm text-gray-800 truncate">{t.title}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
