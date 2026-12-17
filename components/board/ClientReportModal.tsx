'use client';

import { useState, useEffect } from 'react';
import { X, Mail, Copy, Check, Loader2 } from 'lucide-react';
import type { Sprint, Task } from '@/lib/types';
import { fmtDate } from '@/lib/dateUtils';
import { sprintTitle } from '@/lib/sprintLabel';
import { overallProgress } from '@/lib/progress';

interface ReportData {
  mode:            'current' | 'closed';
  sprint:          Sprint | null;
  currentSprint:   Sprint | null;
  nextSprint:      Sprint | null;
  closedSprints:   Sprint[];
  doneTasks:       Task[];
  wipTasks:        Task[];
  planningTasks:   Task[];
  currentTasks:    Task[];
  nextSprintTasks: Task[];
  backlogTasks:    Task[];
}

// Fixed table width so the pasted HTML doesn't stretch across the whole mail window
const TABLE_W = 640;
const COLS = [70, 370, 200];

const taskTitle = (t: Task) => (t.title?.trim() ? t.title : 'ללא כותרת');

// ── HTML email generator ──────────────────────────────────────────────────────
function generateEmailHtml(data: ReportData): string {
  const sp = data.sprint;
  const sprintLabel = sprintTitle(sp, 'הספרינט');

  const th = (text: string) =>
    `<th style="border:1px solid #d1d5db;padding:6px 10px;background:#f3f4f6;text-align:right;font-weight:600;color:#374151;font-size:13px;">${text}</th>`;
  const td = (text: string, color = '#374151') =>
    `<td style="border:1px solid #e5e7eb;padding:6px 10px;color:${color};font-size:13px;vertical-align:top;">${text}</td>`;

  const table = (widths: number[], head: string[], rows: string) => `
    <table width="${TABLE_W}" style="border-collapse:collapse;width:${TABLE_W}px;max-width:100%;table-layout:fixed;margin-bottom:8px;">
      <colgroup>${widths.map(w => `<col width="${w}" style="width:${w}px;">`).join('')}</colgroup>
      <thead><tr>${head.map(th).join('')}</tr></thead>
      <tbody>${rows}</tbody>
    </table>`;

  const section = (title: string, accent: string, body: string) => `
    <h3 style="color:${accent};font-size:15px;margin:22px 0 6px;border-bottom:2px solid ${accent}33;padding-bottom:6px;width:${TABLE_W}px;max-width:100%;">${title}</h3>
    ${body}`;

  const taskTable = (tasks: Task[], statusFn: (t: Task) => string) =>
    table(COLS, ['מס׳', 'כותרת', 'סטטוס'],
      tasks.length === 0
        ? `<tr>${td('—', '#9ca3af')}${td('אין משימות', '#9ca3af')}${td('—', '#9ca3af')}</tr>`
        : tasks.map(t => `<tr>${td(`#${t.id}`)}${td(taskTitle(t))}${td(statusFn(t))}</tr>`).join(''));

  // Schedule — preprod date (set when the sprint was closed) falls back to the old QA date
  const preprod = sp?.preprod_date ?? sp?.qa_date ?? null;
  const scheduleRows = [
    ['תחילת בדיקות', sp?.testing_start_date],
    ['סיום בדיקות',  sp?.testing_end_date],
    ['עלייה לפרפרוד', preprod],
    ['עלייה לפרודקשן', sp?.prod_date],
  ]
    .map(([label, val]) => `<tr>${td(label as string)}${td(`<strong>${val ? fmtDate(val as string) : '—'}</strong>`)}</tr>`)
    .join('');
  const schedule = section('לוח זמנים', '#1d4ed8', table([300, 340], ['מועד', 'תאריך'], scheduleRows));

  const parts: string[] = [schedule];

  if (data.mode === 'closed') {
    const newLabel = sprintTitle(data.currentSprint, 'הספרינט הנוכחי');
    parts.push(
      section(`משימות שהסתיימו ב${sprintLabel}`, '#16a34a', taskTable(data.doneTasks, () => 'הסתיים ✓')),
      section(`משימות בביצוע — עברו מ${sprintLabel} ל${newLabel}`, '#d97706',
        taskTable(data.wipTasks, () => `לא סיימנו ב${sprintLabel}, עבר ל${newLabel}`)),
    );
    if (data.planningTasks.length || data.sprint?.id === data.closedSprints[0]?.id) {
      parts.push(section(`תכנון ${newLabel}`, '#2563eb', taskTable(data.planningTasks, () => `מתוכנן ל${newLabel}`)));
    }
  } else {
    parts.push(
      section(`משימות ב${sprintLabel}`, '#16a34a', taskTable(data.currentTasks, t => {
        const p = overallProgress(t);
        return p >= 100 ? 'הושלם ✓' : p > 0 ? `בביצוע · ${p}%` : 'טרם החל';
      })),
    );
    const nextLabel = sprintTitle(data.nextSprint, 'הספרינט הבא');
    parts.push(section(`תכנון ${nextLabel}`, '#2563eb', taskTable(data.nextSprintTasks, () => `מתוכנן ל${nextLabel}`)));
  }

  parts.push(section('משימות שמוכנות לפיתוח וטרם נכנסו לספרינט', '#6b7280', taskTable(data.backlogTasks, () => 'ממתין לפיתוח')));

  const intro = data.mode === 'closed' ? `מצ&quot;ב סיכום ${sprintLabel}.` : `מצ&quot;ב מצב ${sprintLabel}.`;
  return `
<div dir="rtl" style="font-family:Arial,sans-serif;font-size:14px;color:#111827;width:${TABLE_W}px;max-width:100%;line-height:1.6;">
  <p style="color:#6b7280;margin-bottom:16px;">שלום,<br>${intro}</p>
  ${parts.join('\n')}
  <p style="color:#9ca3af;font-size:12px;margin-top:28px;border-top:1px solid #e5e7eb;padding-top:10px;">
    סיכום אוטומטי · ${new Date().toLocaleDateString('he-IL')}
  </p>
</div>`.trim();
}

// ── Plain-text version (mailto body / clipboard fallback) ─────────────────────
function generatePlainText(data: ReportData): string {
  const sp = data.sprint;
  const sprintLabel = sprintTitle(sp, 'הספרינט');
  const list = (tasks: Task[], statusFn: (t: Task) => string) =>
    tasks.length === 0
      ? '  — אין משימות\n'
      : tasks.map(t => `  • #${t.id} — ${taskTitle(t)} [${statusFn(t)}]`).join('\n') + '\n';
  const d = (v?: string | null) => (v ? fmtDate(v) : '—');

  const lines = [
    `${data.mode === 'closed' ? 'סיכום' : 'מצב'} ${sprintLabel}`,
    '═'.repeat(40),
    '',
    '📅 לוח זמנים',
    `  תחילת בדיקות:   ${d(sp?.testing_start_date)}`,
    `  סיום בדיקות:    ${d(sp?.testing_end_date)}`,
    `  עלייה לפרפרוד:  ${d(sp?.preprod_date ?? sp?.qa_date)}`,
    `  עלייה לפרודקשן: ${d(sp?.prod_date)}`,
    '',
  ];

  if (data.mode === 'closed') {
    const newLabel = sprintTitle(data.currentSprint, 'הספרינט הנוכחי');
    lines.push(
      `✅ משימות שהסתיימו ב${sprintLabel}`, list(data.doneTasks, () => 'הסתיים'),
      `🔄 משימות בביצוע — עברו מ${sprintLabel} ל${newLabel}`, list(data.wipTasks, () => `עבר ל${newLabel}`),
    );
    if (data.planningTasks.length) {
      lines.push(`📋 תכנון ${newLabel}`, list(data.planningTasks, () => `מתוכנן ל${newLabel}`));
    }
  } else {
    const nextLabel = sprintTitle(data.nextSprint, 'הספרינט הבא');
    lines.push(
      `📌 משימות ב${sprintLabel}`,
      list(data.currentTasks, t => { const p = overallProgress(t); return p >= 100 ? 'הושלם' : `${p}%`; }),
      `📋 תכנון ${nextLabel}`, list(data.nextSprintTasks, () => `מתוכנן ל${nextLabel}`),
    );
  }
  lines.push('📦 משימות שמוכנות לפיתוח וטרם נכנסו לספרינט', list(data.backlogTasks, () => 'ממתין'));
  return lines.join('\n');
}

// ── Modal ─────────────────────────────────────────────────────────────────────
interface Props {
  onClose: () => void;
  /** 'current' (default), 'latest' (last closed sprint) or a closed sprint id */
  initialSprint?: 'current' | 'latest' | number;
}

export default function ClientReportModal({ onClose, initialSprint = 'current' }: Props) {
  const [selected, setSelected] = useState<string>(String(initialSprint));
  const [data,     setData]     = useState<ReportData | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [copied,   setCopied]   = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/report/sprint?sprint=${encodeURIComponent(selected)}`)
      .then(r => r.json())
      .then((d: ReportData) => { setData(d); setLoading(false); });
  }, [selected]);

  const copyHtml = async () => {
    if (!data) return;
    const html = generateEmailHtml(data);
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html':  new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([generatePlainText(data)], { type: 'text/plain' }),
        }),
      ]);
    } catch {
      await navigator.clipboard.writeText(generatePlainText(data));
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const openMailto = () => {
    if (!data) return;
    const subject = `${data.mode === 'closed' ? 'סיכום' : 'מצב'} ${sprintTitle(data.sprint, 'ספרינט')}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(generatePlainText(data))}`;
  };

  const closed = data?.closedSprints ?? [];
  // 'latest' resolves to a concrete id once data is loaded, keep the selector in sync
  const selectValue = data?.mode === 'closed' && data.sprint ? String(data.sprint.id) : data ? 'current' : selected;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col"
        dir="rtl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b flex-shrink-0">
          <div>
            <h2 className="font-bold text-gray-800 text-lg">דוח סיכום</h2>
            {data?.sprint && (
              <p className="text-sm text-gray-400 mt-0.5">
                {data.mode === 'closed' ? 'ספרינט שנסגר' : 'ספרינט נוכחי'} · {sprintTitle(data.sprint)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <select
              data-testid="report-sprint-select"
              value={selectValue}
              onChange={e => setSelected(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-gray-700 bg-white"
            >
              <option value="current">ספרינט נוכחי{data?.currentSprint ? ` · ${sprintTitle(data.currentSprint)}` : ''}</option>
              {closed.map(s => (
                <option key={s.id} value={String(s.id)}>
                  סיכום {sprintTitle(s)}{s.completed_at ? ` · נסגר ${fmtDate(s.completed_at.slice(0, 10))}` : ''}
                </option>
              ))}
            </select>
            <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Preview */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading || !data ? (
            <div className="flex items-center justify-center py-16 text-gray-400 gap-2">
              <Loader2 size={20} className="animate-spin" /> טוען נתונים...
            </div>
          ) : !data.sprint ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-2">
              <Mail size={32} className="opacity-20" />
              <p className="text-sm">אין ספרינט להצגה</p>
            </div>
          ) : (
            <div
              className="border border-gray-200 rounded-xl p-5 bg-gray-50 text-sm overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: generateEmailHtml(data) }}
            />
          )}
        </div>

        {/* Footer */}
        {data?.sprint && (
          <div className="px-6 py-4 border-t bg-gray-50 rounded-b-2xl flex items-center gap-3 flex-wrap flex-shrink-0">
            <p className="text-xs text-gray-400 flex-1">
              העתק את ה-HTML ולאחר מכן הדבק ישירות בגוף המייל ב-Outlook / Gmail
            </p>
            <button
              onClick={openMailto}
              className="flex items-center gap-2 border border-gray-300 text-gray-600 hover:bg-gray-100 text-sm px-4 py-2 rounded-lg transition-colors"
            >
              <Mail size={15} />
              פתח מייל
            </button>
            <button
              onClick={copyHtml}
              className={`flex items-center gap-2 text-sm px-4 py-2 rounded-lg font-medium transition-colors ${
                copied ? 'bg-green-500 text-white' : 'bg-blue-500 hover:bg-blue-600 text-white'
              }`}
            >
              {copied ? <><Check size={15} /> הועתק!</> : <><Copy size={15} /> העתק HTML</>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
