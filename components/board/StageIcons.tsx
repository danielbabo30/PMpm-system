'use client';

import { useEffect, useState } from 'react';
import { CheckSquare } from 'lucide-react';
import type { Task } from '@/lib/types';

type Field = 'tests_passed' | 'env_dev' | 'env_preprod' | 'env_prod';

// The four delivery-stage markers shown on every card: tests done, DEV, PP, P.
// Always rendered; active = colored, inactive = faint gray. Clickable: toggles and saves immediately.
export default function StageIcons({ task, className = '', onSaved, large = false }: {
  task: Pick<Task, 'id' | 'tests_passed' | 'env_dev' | 'env_preprod' | 'env_prod' | 'responsible_team'>;
  className?: string;
  onSaved?: (field: Field, value: number) => void;
  /** Bigger, labelled buttons (QA screen). */
  large?: boolean;
}) {
  const [vals, setVals] = useState<Record<Field, boolean>>({
    tests_passed: !!task.tests_passed, env_dev: !!task.env_dev, env_preprod: !!task.env_preprod, env_prod: !!task.env_prod,
  });
  useEffect(() => {
    setVals({ tests_passed: !!task.tests_passed, env_dev: !!task.env_dev, env_preprod: !!task.env_preprod, env_prod: !!task.env_prod });
  }, [task.tests_passed, task.env_dev, task.env_preprod, task.env_prod]);

  // Delivery stages only make sense for Development-team tasks
  if (task.responsible_team !== 'Development') return null;

  const toggle = async (field: Field) => {
    const next = !vals[field];
    setVals(v => ({ ...v, [field]: next }));
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: next ? 1 : 0 }),
    });
    if (!res.ok) setVals(v => ({ ...v, [field]: !next }));
    else onSaved?.(field, next ? 1 : 0);
  };

  const chip = (field: Field, onCls: string, title: string, children: React.ReactNode) => {
    const on = vals[field];
    return (
      <button
        type="button"
        title={`${title}: ${on ? 'כן' : 'לא'} (לחץ לשינוי)`}
        onPointerDown={e => e.stopPropagation()}
        onClick={e => { e.stopPropagation(); toggle(field); }}
        className={`inline-flex items-center justify-center gap-1 rounded font-bold leading-none cursor-pointer transition-colors ${
          large ? 'h-7 min-w-[34px] px-2 text-xs border' : 'h-4 min-w-[18px] px-1 text-[9px]'
        } ${
          on
            ? `${onCls} ${large ? 'border-current shadow-sm' : ''}`
            : `bg-gray-100 hover:bg-gray-200 ${large ? 'text-gray-400 border-gray-200 hover:text-gray-600' : 'text-gray-300 hover:text-gray-500'}`
        }`}
      >
        {children}
      </button>
    );
  };
  return (
    <span className={`inline-flex items-center flex-wrap ${large ? 'gap-1.5' : 'gap-1'} ${className}`} dir={large ? 'rtl' : 'ltr'}>
      {chip('tests_passed', 'bg-emerald-100 text-emerald-700', 'תרחישי בדיקות בוצעו', large ? <><CheckSquare size={14} />תרחישים</> : <CheckSquare size={11} />)}
      {chip('env_dev', 'bg-sky-100 text-sky-700', 'הועלה ל-DEV', 'DEV')}
      {chip('env_preprod', 'bg-amber-100 text-amber-700', 'הועלה ל-PREPROD', 'PP')}
      {chip('env_prod', 'bg-emerald-100 text-emerald-700', 'הועלה ל-PROD', 'P')}
    </span>
  );
}
