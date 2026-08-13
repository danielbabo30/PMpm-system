import * as XLSX from 'xlsx';
import type { Task, TaskStatus, Sprint } from './types';
import { STATUS_LABELS } from './constants';

const PRIORITY_NUM: Record<string, number> = {
  Urgent: 1, High: 2, Medium: 3, Low: 4,
};

function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function exportSprintToExcel(
  tasks: Task[],
  sprintStatus: string,
  sprintName: string,
  sprint?: Sprint | null,
) {
  interface DevTask { title: string; priority: number; notTransferred: boolean }
  const devMap = new Map<number, { name: string; tasks: DevTask[] }>();

  const ensure = (id: number, name: string) => {
    if (!devMap.has(id)) devMap.set(id, { name, tasks: [] });
    return devMap.get(id)!;
  };

  for (const t of tasks) {
    if (t.status !== sprintStatus) continue;
    const priority = PRIORITY_NUM[t.priority] ?? 2;
    const notTransferred = t.responsible_team !== 'Development';

    const samedev = t.backend_dev_id && t.frontend_dev_id && t.backend_dev_id === t.frontend_dev_id;

    if (samedev && t.backend_dev_id && t.backend_dev_name) {
      ensure(t.backend_dev_id, t.backend_dev_name).tasks.push({ title: t.title, priority, notTransferred });
    } else {
      if (t.backend_dev_id && t.backend_dev_name) {
        ensure(t.backend_dev_id, t.backend_dev_name).tasks.push({ title: t.title, priority, notTransferred });
      }
      if (t.frontend_dev_id && t.frontend_dev_name) {
        ensure(t.frontend_dev_id, t.frontend_dev_name).tasks.push({ title: t.title, priority, notTransferred });
      }
    }
  }

  type Row = (string | number)[];
  const rows: Row[] = [];

  // Sprint name header (without status label)
  rows.push([sprintName, '', '', '']);

  // Sprint schedule
  if (sprint) {
    rows.push(['התחלה',     fmtDate(sprint.start_date),          '', '']);
    rows.push(['קוד פריז',  fmtDate(sprint.code_freeze_date),    '', '']);
    if (sprint.testing_start_date || sprint.testing_end_date) {
      rows.push(['טסטים', `${fmtDate(sprint.testing_start_date)} - ${fmtDate(sprint.testing_end_date)}`, '', '']);
    }
    if (sprint.qa_date) {
      rows.push(['QA',  fmtDate(sprint.qa_date), '', '']);
    }
    if (sprint.preprod_date) {
      rows.push(['פרי-פרוד', fmtDate(sprint.preprod_date), '', '']);
    }
    rows.push(['פרוד',      fmtDate(sprint.prod_date),           '', '']);
  }

  // Spacer
  rows.push(['', '', '', '']);

  // Column headers
  rows.push(['תעדוף', 'משימה', 'מפתח', 'הערות']);

  const devs = Array.from(devMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'he'),
  );

  for (const dev of devs) {
    rows.push(['', '', dev.name, '']);
    for (const task of dev.tasks) {
      rows.push([task.priority, task.title, '', task.notTransferred ? 'לא עבר לפיתוח' : '']);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 12 }, { wch: 50 }, { wch: 14 }, { wch: 22 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sprintName.slice(0, 31));
  XLSX.writeFile(wb, `sprint-${sprintName.replace(/\s+/g, '-')}.xlsx`);
}
