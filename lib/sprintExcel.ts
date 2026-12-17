import type { Task, Sprint } from './types';
import { TEAM_LABELS } from './constants';

const PRIORITY_NUM: Record<string, number> = {
  Urgent: 1, High: 2, Medium: 3, Low: 4,
};

function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function esc(s: string | number): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function exportSprintToExcel(
  tasks: Task[],
  sprintStatus: string,
  sprintName: string,
  sprint?: Sprint | null,
) {
  interface DevTask { title: string; priority: number; note: string }
  const devMap = new Map<number, { name: string; tasks: DevTask[] }>();

  const ensure = (id: number, name: string) => {
    if (!devMap.has(id)) devMap.set(id, { name, tasks: [] });
    return devMap.get(id)!;
  };

  const sprintTasks = tasks.filter(t =>
    t.status === sprintStatus ||
    (t.sprint_plan === sprintStatus && t.responsible_team !== 'Development')
  );

  for (const t of sprintTasks) {
    const priority = PRIORITY_NUM[t.priority] ?? 2;
    const note = t.responsible_team !== 'Development'
      ? `צוות ${TEAM_LABELS[t.responsible_team] ?? t.responsible_team}`
      : '';
    const samedev = t.backend_dev_id && t.frontend_dev_id && t.backend_dev_id === t.frontend_dev_id;
    if (samedev && t.backend_dev_id && t.backend_dev_name) {
      ensure(t.backend_dev_id, t.backend_dev_name).tasks.push({ title: t.title, priority, note });
    } else {
      if (t.backend_dev_id && t.backend_dev_name)
        ensure(t.backend_dev_id, t.backend_dev_name).tasks.push({ title: t.title, priority, note });
      if (t.frontend_dev_id && t.frontend_dev_name)
        ensure(t.frontend_dev_id, t.frontend_dev_name).tasks.push({ title: t.title, priority, note });
    }
  }

  const rows: string[] = [];

  const tr = (cells: string) => `<tr>${cells}</tr>`;
  const td = (val: string | number, style = '') =>
    `<td style="border:1px solid #d1d5db;padding:4px 8px;${style}">${esc(val)}</td>`;
  const th = (val: string | number, style = '') =>
    `<td style="border:1px solid #d1d5db;padding:4px 8px;font-weight:bold;${style}">${esc(val)}</td>`;

  // Sprint name header
  rows.push(tr(`<td colspan="4" style="font-weight:bold;font-size:14px;padding:6px 8px;">${esc(sprintName)}</td>`));

  // Sprint schedule
  if (sprint) {
    const schedule: [string, string][] = [
      ['התחלה',    fmtDate(sprint.start_date)],
      ['קוד פריז', fmtDate(sprint.code_freeze_date)],
    ];
    if (sprint.testing_start_date || sprint.testing_end_date)
      schedule.push(['טסטים', `${fmtDate(sprint.testing_start_date)} - ${fmtDate(sprint.testing_end_date)}`]);
    if (sprint.qa_date)      schedule.push(['QA',        fmtDate(sprint.qa_date)]);
    if (sprint.preprod_date) schedule.push(['פרי-פרוד', fmtDate(sprint.preprod_date)]);
    schedule.push(['פרוד', fmtDate(sprint.prod_date)]);
    for (const [label, value] of schedule)
      rows.push(tr(td(label) + td(value) + td('') + td('')));
  }

  // Spacer
  rows.push(tr('<td colspan="4">&nbsp;</td>'));

  // Column headers
  rows.push(tr(
    th('תעדוף', 'background:#e5e7eb;') +
    th('משימה', 'background:#e5e7eb;') +
    th('מפתח',  'background:#e5e7eb;') +
    th('הערות', 'background:#e5e7eb;'),
  ));

  const devs = Array.from(devMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'he'),
  );

  for (const dev of devs) {
    // Developer name row
    rows.push(tr(
      `<td colspan="4" style="font-weight:bold;background:#f3f4f6;border:1px solid #d1d5db;padding:4px 8px;">${esc(dev.name)}</td>`,
    ));
    const sorted = [...dev.tasks].sort((a, b) => a.priority - b.priority);
    for (const task of sorted) {
      const urgentStyle = task.priority === 1 ? 'background:#fef08a;' : '';
      rows.push(tr(
        td(task.priority, urgentStyle) +
        td(task.title) +
        td('') +
        td(task.note),
      ));
    }
  }

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
    xmlns:x="urn:schemas-microsoft-com:office:excel"
    xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8">
<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets>
<x:ExcelWorksheet><x:Name>${esc(sprintName.slice(0, 31))}</x:Name>
<x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head>
<body>
<table dir="rtl" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:12px;">
${rows.join('\n')}
</table>
</body></html>`;

  const bom = '﻿';
  const blob = new Blob([bom + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sprint-${sprintName.replace(/\s+/g, '-')}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}
