'use client';

import { useState } from 'react';
import { Plus, Trash2, ExternalLink, Loader2, Pencil, Check, X } from 'lucide-react';
import type { TaskLink } from '@/lib/types';

interface ExternalLinksProps {
  taskId: string;
  links: TaskLink[];
  onRefresh: () => void;
}

export default function ExternalLinks({ taskId, links, onRefresh }: ExternalLinksProps) {
  const [url,      setUrl]      = useState('');
  const [label,    setLabel]    = useState('');
  const [adding,   setAdding]   = useState(false);
  const [saving,   setSaving]   = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);

  // Edit state
  const [editingId,    setEditingId]    = useState<number | null>(null);
  const [editUrl,      setEditUrl]      = useState('');
  const [editLabel,    setEditLabel]    = useState('');
  const [editSaving,   setEditSaving]   = useState(false);

  const add = async () => {
    if (!url.trim()) return;
    setSaving(true);
    await fetch(`/api/tasks/${taskId}/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, label }),
    });
    setSaving(false);
    setUrl(''); setLabel(''); setAdding(false);
    onRefresh();
  };

  const remove = async (linkId: number) => {
    setRemoving(linkId);
    await fetch(`/api/tasks/${taskId}/links?linkId=${linkId}`, { method: 'DELETE' });
    setRemoving(null);
    onRefresh();
  };

  const startEdit = (link: TaskLink) => {
    setEditingId(link.id);
    setEditUrl(link.url);
    setEditLabel(link.label ?? '');
  };

  const cancelEdit = () => {
    setEditingId(null); setEditUrl(''); setEditLabel('');
  };

  const saveEdit = async () => {
    if (!editUrl.trim() || editingId === null) return;
    setEditSaving(true);
    await fetch(`/api/tasks/${taskId}/links?linkId=${editingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: editUrl, label: editLabel }),
    });
    setEditSaving(false);
    cancelEdit();
    onRefresh();
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Header */}
      <span className="text-sm font-medium text-gray-600">קישורים חיצוניים</span>

      {/* Add form */}
      {adding && (
        <div className="flex flex-col gap-2 p-3 bg-gray-50 rounded-lg">
          <input
            placeholder="URL (https://...)"
            className="border rounded px-2 py-1 text-sm"
            value={url}
            onChange={e => setUrl(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && add()}
            autoFocus
          />
          <input
            placeholder="תווית (אופציונלי)"
            className="border rounded px-2 py-1 text-sm"
            value={label}
            onChange={e => setLabel(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && add()}
          />
          <div className="flex gap-2">
            <button
              onClick={add}
              disabled={saving || !url.trim()}
              className="bg-blue-500 text-white text-xs px-3 py-1.5 rounded hover:bg-blue-600 disabled:opacity-50 flex items-center gap-1.5"
            >
              {saving ? <><Loader2 size={11} className="animate-spin" /> מוסיף...</> : 'הוסף'}
            </button>
            <button
              onClick={() => { setAdding(false); setUrl(''); setLabel(''); }}
              disabled={saving}
              className="text-gray-500 text-xs px-3 py-1 rounded hover:bg-gray-200 disabled:opacity-40"
            >
              ביטול
            </button>
          </div>
        </div>
      )}

      {/* Links list */}
      <div className="flex flex-col gap-1">
        {links.map(link => (
          <div key={link.id}>
            {editingId === link.id ? (
              /* ── Inline edit form ── */
              <div className="flex flex-col gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
                <input
                  placeholder="URL (https://...)"
                  className="border rounded px-2 py-1 text-sm"
                  value={editUrl}
                  onChange={e => setEditUrl(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveEdit()}
                  autoFocus
                />
                <input
                  placeholder="תווית (אופציונלי)"
                  className="border rounded px-2 py-1 text-sm"
                  value={editLabel}
                  onChange={e => setEditLabel(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveEdit()}
                />
                <div className="flex gap-2">
                  <button
                    onClick={saveEdit}
                    disabled={editSaving || !editUrl.trim()}
                    className="bg-blue-500 text-white text-xs px-3 py-1.5 rounded hover:bg-blue-600 disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {editSaving ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                    שמור
                  </button>
                  <button
                    onClick={cancelEdit}
                    disabled={editSaving}
                    className="text-gray-500 text-xs px-3 py-1 rounded hover:bg-gray-200 disabled:opacity-40 flex items-center gap-1"
                  >
                    <X size={11} /> ביטול
                  </button>
                </div>
              </div>
            ) : (
              /* ── Display row ── */
              <div className="flex items-center gap-2 group">
                {/* Link — first in DOM → physical right in RTL */}
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:underline truncate flex-1 flex items-center gap-1.5"
                >
                  <ExternalLink size={13} className="text-gray-400 flex-shrink-0" />
                  {link.label || link.url}
                </a>

                {/* Actions — last in DOM → physical left in RTL */}
                <button
                  onClick={() => startEdit(link)}
                  className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-blue-500 transition-opacity"
                >
                  <Pencil size={13} />
                </button>
                <button
                  onClick={() => remove(link.id)}
                  disabled={removing === link.id}
                  className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 disabled:opacity-50 transition-opacity"
                >
                  {removing === link.id
                    ? <Loader2 size={13} className="animate-spin" />
                    : <Trash2 size={14} />}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add button — below the links */}
      {!adding && (
        <button
          onClick={() => setAdding(true)}
          className="text-blue-500 hover:text-blue-700 text-xs flex items-center gap-1 w-fit"
        >
          <Plus size={14} /> הוסף קישור
        </button>
      )}
    </div>
  );
}
