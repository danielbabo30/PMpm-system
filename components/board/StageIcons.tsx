import { CheckSquare } from 'lucide-react';
import type { Task } from '@/lib/types';

// The four delivery-stage markers shown on every card: tests done, DEV, PP, P.
// Always rendered; active = colored, inactive = faint gray.
export default function StageIcons({ task, className = '' }: { task: Pick<Task, 'tests_passed' | 'env_dev' | 'env_preprod' | 'env_prod' | 'responsible_team'>; className?: string }) {
  // Delivery stages only make sense for Development-team tasks
  if (task.responsible_team !== 'Development') return null;
  const chip = (on: boolean, onCls: string, title: string, children: React.ReactNode) => (
    <span
      title={`${title}: ${on ? 'כן' : 'לא'}`}
      className={`inline-flex items-center justify-center h-4 min-w-[18px] px-1 rounded text-[9px] font-bold leading-none ${
        on ? onCls : 'bg-gray-100 text-gray-300'
      }`}
    >
      {children}
    </span>
  );
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} dir="ltr">
      {chip(!!task.tests_passed, 'bg-emerald-100 text-emerald-700', 'תרחישי בדיקות בוצעו', <CheckSquare size={11} />)}
      {chip(!!task.env_dev, 'bg-sky-100 text-sky-700', 'הועלה ל-DEV', 'DEV')}
      {chip(!!task.env_preprod, 'bg-amber-100 text-amber-700', 'הועלה ל-PREPROD', 'PP')}
      {chip(!!task.env_prod, 'bg-emerald-100 text-emerald-700', 'הועלה ל-PROD', 'P')}
    </span>
  );
}
