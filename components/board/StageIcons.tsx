'use client';

import { useEffect, useState } from 'react';
import { CheckSquare } from 'lucide-react';
import type { Task } from '@/lib/types';

type Field = 'tests_passed' | 'env_dev' | 'env_preprod' | 'env_prod';

// The four delivery-stage markers shown on every card: tests done, DEV, PP, P.
// Always rendered; active = colored, inactive = faint gray. Clickable: toggles and saves immediately.
export default function StageIcons({ task, className = '', onSaved }: {
  task: Pick<Task, 'id' | 'tests_passed' | 'env_dev' | 'env_preprod' | 'env_prod' | 'responsible_team'>;
  className?: string;
  onSaved?: () => void;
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
    else onSaved?.();
  };

  const chip = (field: Field, onCls: string, title: string, children: React.ReactNode) => {
    const on = vals[field];
    return (
      <button
        type="button"
        title={`${title}: ${on ? 'כן' : 'לא'} (לחץ לשינוי)`}
        onPointerDown={e => e.stopPropagation()}
        onClick={e => { e.stopPropagation(); toggle(field); }}
        className={`inline-flex items-center justify-center h-4 min-w-[18px] px-1 rounded text-[9px] font-bold leading-none cursor-pointer transition-colors ${
          on ? onCls : 'bg-gray-100 text-gray-300 hover:bg-gray-200 hover:text-gray-500'
        }`}
      >
        {children}
      </button>
    );
  };
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} dir="ltr">
      {chip('tests_passed', 'bg-emerald-100 text-emerald-700', 'תרחישי בדיקות בוצעו', <CheckSquare size={11} />)}
      {chip('env_dev', 'bg-sky-100 text-sky-700', 'הועלה ל-DEV', 'DEV')}
      {chip('env_preprod', 'bg-amber-100 text-amber-700', 'הועלה ל-PREPROD', 'PP')}
      {chip('env_prod', 'bg-emerald-100 text-emerald-700', 'הועלה ל-PROD', 'P')}
    </span>
  );
}
