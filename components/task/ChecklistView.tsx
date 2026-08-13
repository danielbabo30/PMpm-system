'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';

interface ChecklistItem {
  id: number;
  task_id: string;
  title: string;
  description: string | null;
  completed: boolean;
  assignee_ids: number[];
  sort_order: number;
}

interface SimpleUser {
  id: number;
  name: string;
}

interface Props {
  taskId: string;
}

const AVATAR_COLORS = [
  'bg-blue-100 text-blue-700',
  'bg-green-100 text-green-700',
  'bg-purple-100 text-purple-700',
  'bg-orange-100 text-orange-700',
  'bg-pink-100 text-pink-700',
  'bg-teal-100 text-teal-700',
  'bg-yellow-100 text-yellow-700',
  'bg-red-100 text-red-700',
];

function avatarColor(id: number) {
  return AVATAR_COLORS[id % AVATAR_COLORS.length];
}

function initials(name: string) {
  const parts = name.trim().split(' ');
  return parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2);
}

export default function ChecklistView({ taskId }: Props) {
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [users, setUsers] = useState<SimpleUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editingDesc, setEditingDesc] = useState<Record<number, string>>({});
  const [pickerOpenId, setPickerOpenId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [addingTitle, setAddingTitle] = useState('');

  // @mention state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState(0);
  const descTextareaRef = useRef<HTMLTextAreaElement>(null);

  const pickerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const [itemsRes, usersRes] = await Promise.all([
      fetch(`/api/tasks/${taskId}/checklist`),
      fetch('/api/users'),
    ]);
    const itemsData = await itemsRes.json();
    const usersData = await usersRes.json();
    setItems(Array.isArray(itemsData) ? itemsData : []);
    setUsers(
      Array.isArray(usersData) ? usersData.map((u: any) => ({ id: u.id, name: u.name })) : [],
    );
    setLoading(false);
  }, [taskId]);

  useEffect(() => { load(); }, [load]);

  // Close assignee picker on outside click
  useEffect(() => {
    if (!pickerOpenId) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpenId(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [pickerOpenId]);

  const patchItem = async (id: number, updates: object) => {
    await fetch(`/api/tasks/${taskId}/checklist/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
  };

  const toggleCompleted = async (item: ChecklistItem) => {
    const newVal = !item.completed;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, completed: newVal } : i)));
    await patchItem(item.id, { completed: newVal });
  };

  const toggleAssignee = async (item: ChecklistItem, userId: number) => {
    const already = item.assignee_ids.includes(userId);
    const newIds = already
      ? item.assignee_ids.filter((id) => id !== userId)
      : [...item.assignee_ids, userId];
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, assignee_ids: newIds } : i)));
    await patchItem(item.id, { assignee_ids: newIds });
  };

  const saveDescription = async (item: ChecklistItem) => {
    const desc = editingDesc[item.id] ?? item.description ?? '';
    await patchItem(item.id, { description: desc || null });
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, description: desc || null } : i)),
    );
    setExpandedId(null);
    setMentionQuery(null);
  };

  const deleteItem = async (id: number) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (expandedId === id) { setExpandedId(null); setMentionQuery(null); }
    if (pickerOpenId === id) setPickerOpenId(null);
    await fetch(`/api/tasks/${taskId}/checklist/${id}`, { method: 'DELETE' });
  };

  const addItem = async () => {
    const title = addingTitle.trim();
    if (!title) return;
    const res = await fetch(`/api/tasks/${taskId}/checklist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    const data = await res.json();
    if (data.id) setItems((prev) => [...prev, data]);
    setAddingTitle('');
    setAdding(false);
  };

  // Detect @mention while typing in description textarea
  const handleDescChange = (itemId: number, value: string) => {
    setEditingDesc((prev) => ({ ...prev, [itemId]: value }));
    const el = descTextareaRef.current;
    const cursor = el?.selectionStart ?? value.length;
    const textBefore = value.slice(0, cursor);
    const match = textBefore.match(/@([^\s@]*)$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionStart(cursor - match[0].length);
    } else {
      setMentionQuery(null);
    }
  };

  // Insert @Name into textarea at mention position
  const insertMention = (itemId: number, user: SimpleUser) => {
    const current = editingDesc[itemId] ?? '';
    const el = descTextareaRef.current;
    const cursor = el?.selectionStart ?? current.length;
    const before = current.slice(0, mentionStart);
    const after = current.slice(cursor);
    const inserted = `@[${user.name}] `;
    const newVal = before + inserted + after;
    setEditingDesc((prev) => ({ ...prev, [itemId]: newVal }));
    setMentionQuery(null);
    setTimeout(() => {
      if (el) {
        const newPos = mentionStart + inserted.length;
        el.setSelectionRange(newPos, newPos);
        el.focus();
      }
    }, 0);
  };

  const mentionResults = mentionQuery !== null
    ? users.filter((u) =>
        mentionQuery === '' || u.name.toLowerCase().includes(mentionQuery.toLowerCase()),
      )
    : [];

  if (loading) {
    return <div className="text-sm text-gray-400 py-6 text-center">טוען...</div>;
  }

  const completedCount = items.filter((i) => i.completed).length;

  return (
    <div className="flex flex-col gap-1" dir="rtl">
      {/* Progress bar */}
      {items.length > 0 && (
        <div className="flex items-center gap-3 mb-3">
          <div className="flex-1 bg-gray-100 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-blue-500 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${(completedCount / items.length) * 100}%` }}
            />
          </div>
          <span className="text-xs text-gray-400 shrink-0 tabular-nums">
            {completedCount}/{items.length}
          </span>
        </div>
      )}

      {/* Items */}
      {items.map((item) => {
        const assignedUsers = users.filter((u) => item.assignee_ids.includes(u.id));
        return (
          <div key={item.id} className="flex flex-col">
            {/* Row */}
            <div className="flex items-start gap-2 py-2 px-2 rounded-lg group hover:bg-gray-50 transition-colors">
              {/* Circle */}
              <button
                onClick={() => toggleCompleted(item)}
                className={`mt-0.5 w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center transition-colors ${
                  item.completed ? 'bg-blue-500 border-blue-500' : 'border-gray-300 hover:border-blue-400'
                }`}
              >
                {item.completed && (
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>

              {/* Title */}
              <button
                onClick={() => {
                  if (expandedId === item.id) {
                    setExpandedId(null);
                    setMentionQuery(null);
                  } else {
                    setExpandedId(item.id);
                    setEditingDesc((prev) => ({ ...prev, [item.id]: item.description ?? '' }));
                  }
                }}
                className={`flex-1 text-right text-sm leading-snug transition-colors ${
                  item.completed ? 'line-through text-gray-400' : 'text-gray-800 hover:text-blue-600'
                }`}
              >
                {item.title}
              </button>

              {/* Assignee avatars + picker */}
              <div
                className="relative flex items-center gap-1 shrink-0"
                ref={pickerOpenId === item.id ? pickerRef : undefined}
              >
                {assignedUsers.map((u) => (
                  <span
                    key={u.id}
                    title={u.name}
                    className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center uppercase ${avatarColor(u.id)}`}
                  >
                    {initials(u.name)}
                  </span>
                ))}
                <button
                  onClick={() => setPickerOpenId(pickerOpenId === item.id ? null : item.id)}
                  className="w-6 h-6 rounded-full border border-dashed border-gray-300 text-gray-400 hover:border-blue-400 hover:text-blue-500 flex items-center justify-center text-sm leading-none transition-colors"
                  title="תייג אנשים"
                >
                  +
                </button>
                {pickerOpenId === item.id && (
                  <div
                    ref={pickerRef}
                    className="absolute left-0 top-8 z-20 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-[160px] max-h-52 overflow-y-auto"
                  >
                    {users.length === 0 && (
                      <div className="px-3 py-2 text-xs text-gray-400">אין משתמשים</div>
                    )}
                    {users.map((u) => {
                      const selected = item.assignee_ids.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          onClick={() => toggleAssignee(item, u.id)}
                          className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-right hover:bg-gray-50 transition-colors ${
                            selected ? 'text-blue-600' : 'text-gray-700'
                          }`}
                        >
                          <span className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center uppercase shrink-0 ${avatarColor(u.id)}`}>
                            {initials(u.name)}
                          </span>
                          <span className="flex-1 truncate">{u.name}</span>
                          {selected && (
                            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Delete */}
              <button
                onClick={() => deleteItem(item.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-red-400 transition-opacity shrink-0"
              >
                <Trash2 size={14} />
              </button>
            </div>

            {/* Expanded description panel */}
            {expandedId === item.id && (
              <div className="mr-8 ml-2 mb-2 flex flex-col gap-2 border border-gray-200 rounded-lg p-3 bg-gray-50">
                <div className="relative">
                  <textarea
                    ref={descTextareaRef}
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:border-blue-300 bg-white"
                    rows={3}
                    maxLength={500}
                    placeholder="הוסף תיאור... (השתמש ב-@ לתיוג)"
                    value={editingDesc[item.id] ?? ''}
                    onChange={(e) => handleDescChange(item.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setMentionQuery(null);
                    }}
                  />

                  {/* @mention dropdown */}
                  {mentionQuery !== null && mentionResults.length > 0 && (
                    <div className="absolute right-0 top-full mt-1 z-30 bg-white border border-gray-200 rounded-xl shadow-lg py-1 w-full max-h-40 overflow-y-auto">
                      {mentionResults.map((u) => (
                        <button
                          key={u.id}
                          onMouseDown={(e) => { e.preventDefault(); insertMention(item.id, u); }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-right hover:bg-blue-50 transition-colors"
                        >
                          <span className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center uppercase shrink-0 ${avatarColor(u.id)}`}>
                            {initials(u.name)}
                          </span>
                          <span className="flex-1">{u.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-400">
                    {(editingDesc[item.id] ?? '').length}/500
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setExpandedId(null); setMentionQuery(null); }}
                      className="text-xs px-3 py-1 text-gray-500 hover:bg-gray-200 rounded-lg"
                    >
                      ביטול
                    </button>
                    <button
                      onClick={() => saveDescription(item)}
                      className="text-xs px-3 py-1 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
                    >
                      שמור
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Add item */}
      {adding ? (
        <div className="flex items-center gap-2 mt-2 px-2">
          <div className="w-5 h-5 shrink-0 rounded-full border-2 border-gray-200 mt-0.5" />
          <input
            autoFocus
            className="flex-1 text-sm border-b border-gray-300 focus:outline-none focus:border-blue-400 py-1 bg-transparent"
            placeholder="כותרת הפריט..."
            value={addingTitle}
            onChange={(e) => setAddingTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addItem();
              if (e.key === 'Escape') { setAdding(false); setAddingTitle(''); }
            }}
          />
          <button
            onClick={addItem}
            className="text-xs px-3 py-1.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 shrink-0"
          >
            הוסף
          </button>
          <button
            onClick={() => { setAdding(false); setAddingTitle(''); }}
            className="text-xs text-gray-400 hover:text-gray-600 shrink-0"
          >
            ביטול
          </button>
        </div>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="flex items-center gap-2 text-sm text-gray-400 hover:text-blue-500 py-2 px-2 mt-1 w-fit rounded-lg hover:bg-blue-50 transition-colors"
        >
          <Plus size={15} />
          הוסף פריט
        </button>
      )}
    </div>
  );
}
