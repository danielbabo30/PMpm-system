'use client';

import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { PRIORITY_LABELS, PRIORITY_COLORS } from '@/lib/constants';
import type { Task } from '@/lib/types';

// Strip anything executable from the stored (rich-text) description before showing it.
function safeHtml(text: string): string {
  const isHtml = /<[a-zA-Z]/.test(text);
  const esc = (c: string) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string);
  const html = isHtml ? text : text.replace(/[&<>]/g, esc).replace(/\n/g, '<br>');
  return html
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

/** Read-only task popup for developers: title, description, priority, US and links. */
export default function DeveloperTaskModal({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const [task, setTask] = useState<Task | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/tasks/${taskId}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(t => { if (alive) setTask(t); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [taskId]);

  const usHref = task?.us_link && /^https?:\/\//i.test(task.us_link) ? task.us_link : null;
  const links = (task?.links ?? []).filter(l => /^https?:\/\//i.test(l.url));

  return (
    <Modal open={true} onClose={onClose} wide={true} noPadding={false}>
      <div className="flex flex-col gap-4" dir="rtl">
        {!task && !failed && <div className="text-gray-400 text-sm py-8 text-center">טוען...</div>}
        {failed && <div className="text-red-500 text-sm py-8 text-center">לא ניתן לטעון את המשימה</div>}
        {task && (
          <>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-300 font-mono">#{task.id}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[task.priority] ?? 'bg-gray-100 text-gray-600'}`}>
                  תעדוף: {PRIORITY_LABELS[task.priority] ?? task.priority}
                </span>
              </div>
              <h2 className="text-xl font-bold text-gray-900">{task.title}</h2>
              {!task.is_spec_locked && <p className="text-sm font-medium text-amber-600">אפיון לא סגור</p>}
              {!task.is_design_locked && <p className="text-sm font-medium text-amber-600">עיצוב לא סגור</p>}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-gray-600">תיאור</span>
              {task.description
                ? <div className="prose prose-sm max-w-none text-gray-800 break-words" dangerouslySetInnerHTML={{ __html: safeHtml(task.description) }} />
                : <span className="text-sm text-gray-400">אין תיאור</span>}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-gray-600">US</span>
              {usHref
                ? <a href={usHref} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1">US {task.us_text} <ExternalLink size={13} /></a>
                : <span className="text-sm text-gray-400">{task.us_text || 'אין'}</span>}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-gray-600">קישורים</span>
              {links.length === 0 && <span className="text-sm text-gray-400">אין קישורים</span>}
              {links.map(l => (
                <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1 break-all">
                  <ExternalLink size={13} /> {l.label || l.url}
                </a>
              ))}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
