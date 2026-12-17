'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface Att { id: number; filename: string; mime: string; size: number; uploaded_by_name: string | null; created_at: string }

const MAX_BYTES = 4 * 1024 * 1024;

function fmtSize(n: number) {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(n / 1024))}KB`;
}

// Word / PDF files attached to a task (shown under the description)
export default function Attachments({ taskId }: { taskId: string }) {
  const [files, setFiles] = useState<Att[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/tasks/${taskId}/attachments`).catch(() => null);
    const data = res && res.ok ? await res.json() : [];
    setFiles(Array.isArray(data) ? data : []);
  }, [taskId]);

  useEffect(() => { load(); }, [load]);

  const upload = async (list: FileList | File[]) => {
    setError('');
    setBusy(true);
    for (const f of Array.from(list)) {
      if (f.size > MAX_BYTES) { setError(`"${f.name}" גדול מדי (מקסימום 4MB)`); continue; }
      const fd = new FormData();
      fd.append('file', f);
      const res = await fetch(`/api/tasks/${taskId}/attachments`, { method: 'POST', body: fd }).catch(() => null);
      if (!res || !res.ok) {
        const d = res ? await res.json().catch(() => ({})) : {};
        setError(d.error || `שגיאה בהעלאת "${f.name}"`);
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
    load();
  };

  const remove = async (a: Att) => {
    if (!confirm(`למחוק את הקובץ "${a.filename}"?`)) return;
    setFiles(prev => prev.filter(x => x.id !== a.id));
    await fetch(`/api/tasks/${taskId}/attachments/${a.id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div
      className={`flex flex-col gap-1.5 rounded-lg ${drag ? 'bg-blue-50 ring-2 ring-blue-300' : ''}`}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}
      data-testid="task-attachments"
    >
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-gray-600">קבצים מצורפים</span>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-lg disabled:opacity-50"
        >
          {busy ? 'מעלה...' : '+ הוסף קובץ (Word / PDF)'}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={e => e.target.files && e.target.files.length && upload(e.target.files)}
        />
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
      {files.length > 0 && (
        <ul className="flex flex-col gap-1">
          {files.map(a => (
            <li key={a.id} className="flex items-center gap-2 text-sm border rounded-lg px-3 py-1.5 bg-gray-50">
              <span>{a.mime === 'application/pdf' ? '📕' : '📘'}</span>
              <a
                href={`/api/tasks/${taskId}/attachments/${a.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-0 truncate text-blue-600 hover:underline"
                title={a.filename}
              >
                {a.filename}
              </a>
              <span className="text-xs text-gray-400 tabular-nums">{fmtSize(a.size)}</span>
              <button
                type="button"
                onClick={() => remove(a)}
                title="הסר קובץ"
                className="text-gray-300 hover:text-red-500 text-base leading-none"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
