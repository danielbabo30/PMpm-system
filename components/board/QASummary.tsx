'use client';

import { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Task } from '@/lib/types';

/** Open task = not marked as delivered to PROD yet (no "P" marker). Frozen tasks still count. */
export const isOpenTask = (t: Task) => !t.env_prod;

export interface QAGroup { key: string; label: string; tasks: Task[]; past: boolean }

const strip = (l: string) => l.replace(/ספרינט\s*/g, '').trim() || l;

/** Counters board shown above the QA screens: per counter, closed sprints on the top row and current/future below. */
export default function QASummary({ groups }: { groups: QAGroup[] }) {
  const [open, setOpen] = useState(true);
  useEffect(() => { try { if (localStorage.getItem('qa-summary-hidden') === '1') setOpen(false); } catch { /* ignore */ } }, []);
  const toggle = () => setOpen(v => { try { localStorage.setItem('qa-summary-hidden', v ? '1' : '0'); } catch { /* ignore */ } return !v; });

  const dev = (g: QAGroup) => g.tasks.filter(t => t.responsible_team === 'Development');
  const defs = [
    { key: 'open',  title: 'משימות פתוחות',            pick: (ts: Task[]) => ts.filter(isOpenTask),                            cls: 'text-gray-800',    bg: 'bg-white' },
    { key: 'tests', title: 'פתוחות בלי תרחישי בדיקות', pick: (ts: Task[]) => ts.filter(t => isOpenTask(t) && !t.tests_passed), cls: 'text-red-600',     bg: 'bg-red-50' },
    { key: 'dev',   title: 'פתוחות ב-DEV',              pick: (ts: Task[]) => ts.filter(t => !t.env_dev),                        cls: 'text-sky-700',     bg: 'bg-sky-50' },
    { key: 'pp',    title: 'פתוחות ב-PP',               pick: (ts: Task[]) => ts.filter(t => !t.env_preprod),                    cls: 'text-amber-700',   bg: 'bg-amber-50' },
    { key: 'p',     title: 'פתוחות ב-P',                pick: (ts: Task[]) => ts.filter(t => !t.env_prod),                       cls: 'text-emerald-700', bg: 'bg-emerald-50' },
  ];
  const rows = [groups.filter(g => g.past), groups.filter(g => !g.past)].filter(r => r.length > 0);

  return (
    <div className="mb-3" data-testid="qa-summary">
      <button
        type="button"
        onClick={toggle}
        data-testid="qa-summary-toggle"
        className="flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-700 mb-1.5 px-1"
      >
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {open ? 'צמצם סיכום' : 'הצג סיכום'}
      </button>
      {open && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {defs.map(d => (
            <div key={d.key} data-testid={`qa-tile-${d.key}`} className={`rounded-lg border border-gray-200 px-3 py-2 ${d.bg}`}>
              <div className="text-[11px] font-semibold text-gray-600 mb-1.5 text-center">{d.title}</div>
              <div className="flex flex-col gap-1.5">
                {rows.map((row, i) => (
                  <div key={i} className={`grid grid-cols-3 gap-1 ${i > 0 ? 'pt-1.5 border-t border-black/5' : ''}`}>
                    {row.map(g => {
                      const n = d.pick(dev(g)).length;
                      return (
                        <div key={g.key} className="flex flex-col items-center leading-tight min-w-0">
                          <span className="text-[10px] text-gray-500 truncate max-w-full">{strip(g.label)}</span>
                          <span className={`text-xl font-bold tabular-nums ${n ? d.cls : 'text-gray-300'}`}>{n}</span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
