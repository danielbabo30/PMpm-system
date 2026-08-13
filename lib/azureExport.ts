import type { Task, TaskLink } from './types';

function csvField(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

interface FullTask extends Task {
  links?: TaskLink[];
}

async function fetchTaskDetails(taskId: string): Promise<FullTask> {
  const res = await fetch(`/api/tasks/${taskId}`);
  return res.json();
}

export async function downloadAzureCsv(
  tasks: Task[],
  iterationPath: string,
  fileName: string,
): Promise<void> {
  // Fetch full task details (includes links) in parallel
  const fullTasks = await Promise.all(tasks.map(t => fetchTaskDetails(t.id)));

  const headers = 'State,Work Item Type,Title,Iteration Path,Description,Acceptance Criteria';

  const rows = fullTasks.map(task => {
    const links = task.links ?? [];
    const acceptanceCriteria = links.length > 0
      ? `<div>${links.map(l => `<a href="${l.url}">${l.label ?? l.url}</a>`).join(' ')}</div>`
      : '';

    return [
      'New',
      'Product Backlog Item',
      task.title,
      iterationPath,
      task.description ?? '',
      acceptanceCriteria,
    ].map(csvField).join(',');
  });

  const csv = [headers, ...rows].join('\r\n');
  // BOM for proper Hebrew rendering in Excel
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
