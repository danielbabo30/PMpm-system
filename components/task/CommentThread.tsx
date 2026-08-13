'use client';

import { useState, useEffect, useRef } from 'react';
import { MessageSquare, Reply, X, Pencil, Check } from 'lucide-react';
import { useCurrentUser } from '@/lib/userContext';
import { fmtTimestamp } from '@/lib/dateUtils';
import type { Comment } from '@/lib/types';

// ── @Mention helpers ─────────────────────────────────────────────────────────
interface MentionUser { id: number; name: string }

function getMentionQuery(text: string, cursor: number): string | null {
  const before = text.slice(0, cursor);
  const m = before.match(/@([^\s@]*)$/);
  return m ? m[1] : null;
}

function replaceMention(text: string, cursor: number, name: string): { text: string; cursor: number } {
  const before = text.slice(0, cursor);
  const after  = text.slice(cursor);
  const replaced = before.replace(/@([^\s@]*)$/, `@[${name}] `);
  return { text: replaced + after, cursor: replaced.length };
}

function renderBody(body: string): React.ReactNode {
  // Match @[Full Name] (new) or @Word (legacy)
  const parts = body.split(/(@\[[^\]]+\]|@[^\s@]+)/g);
  return parts.map((p, i) => {
    if (p.startsWith('@[') && p.endsWith(']'))
      return <span key={i} className="text-blue-600 font-medium">@{p.slice(2, -1)}</span>;
    if (p.startsWith('@'))
      return <span key={i} className="text-blue-600 font-medium">{p}</span>;
    return <span key={i}>{p}</span>;
  });
}

// ── Image compression ────────────────────────────────────────────────────────
async function compressImage(file: File): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const MAX = 900;
      let { width, height } = img;
      if (width > MAX) { height = Math.round(height * MAX / width); width = MAX; }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.75));
    };
    img.src = url;
  });
}

// ── MentionTextarea ─────────────────────────────────────────────────────────
function MentionTextarea({
  value, onChange, onSubmit, placeholder, rows = 2, users, autoFocus, onImagePaste,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  placeholder: string;
  rows?: number;
  users: MentionUser[];
  autoFocus?: boolean;
  onImagePaste?: (dataUrl: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState(0);

  const filtered = query !== null
    ? users.filter(u => u.name.includes(query)).slice(0, 6)
    : [];

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    const pos = e.target.selectionStart ?? v.length;
    onChange(v);
    setCursorPos(pos);
    setQuery(getMentionQuery(v, pos));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') { setQuery(null); return; }
    if (e.key === 'Enter' && !e.shiftKey) {
      if (filtered.length > 0 && query !== null) {
        e.preventDefault();
        pick(filtered[0]);
        return;
      }
      e.preventDefault();
      onSubmit();
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onImagePaste) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;
        const compressed = await compressImage(file);
        onImagePaste(compressed);
      }
    }
  };

  const pick = (u: MentionUser) => {
    const pos = ref.current?.selectionStart ?? cursorPos;
    const { text, cursor } = replaceMention(value, pos, u.name);
    onChange(text);
    setQuery(null);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <div className="relative">
      <textarea
        ref={ref}
        autoFocus={autoFocus}
        className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none bg-white"
        placeholder={placeholder}
        rows={rows}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
      />
      {filtered.length > 0 && (
        <div className="absolute bottom-full mb-1 right-0 bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-50 min-w-[160px]">
          {filtered.map(u => (
            <button
              key={u.id}
              onMouseDown={e => { e.preventDefault(); pick(u); }}
              className="w-full text-right px-3 py-1.5 text-sm hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
            >
              <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                {u.name[0]}
              </span>
              {u.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Image thumbnails strip ────────────────────────────────────────────────────
function ImageStrip({ images, onRemove }: { images: string[]; onRemove: (i: number) => void }) {
  if (images.length === 0) return null;
  return (
    <div className="flex gap-2 mt-2 flex-wrap">
      {images.map((src, i) => (
        <div key={i} className="relative group">
          <img src={src} alt="" className="h-16 w-24 object-cover rounded-lg border border-gray-200" />
          <button
            type="button"
            onClick={() => onRemove(i)}
            className="absolute -top-1.5 -right-1.5 bg-gray-700 hover:bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <X size={10} />
          </button>
        </div>
      ))}
    </div>
  );
}

// ── Display images in a comment ───────────────────────────────────────────────
function CommentImages({ images }: { images?: string[] }) {
  if (!images?.length) return null;
  return (
    <div className="flex gap-2 mt-2 flex-wrap">
      {images.map((src, i) => (
        <a key={i} href={src} target="_blank" rel="noopener noreferrer">
          <img src={src} alt="" className="h-24 max-w-[200px] object-cover rounded-lg border border-gray-200 hover:opacity-90 transition-opacity cursor-zoom-in" />
        </a>
      ))}
    </div>
  );
}

// ── Single comment ───────────────────────────────────────────────────────────
function CommentItem({
  comment, taskId, onRefresh, depth = 0, currentAuthor, users,
}: {
  comment: Comment;
  taskId: string;
  onRefresh: () => void;
  depth?: number;
  currentAuthor: { id: number | null; name: string };
  users: MentionUser[];
}) {
  const [replyOpen,    setReplyOpen]    = useState(false);
  const [replyText,    setReplyText]    = useState('');
  const [replyImages,  setReplyImages]  = useState<string[]>([]);
  const [replyLoading, setReplyLoading] = useState(false);

  const [isEditing,   setIsEditing]   = useState(false);
  const [editText,    setEditText]    = useState(comment.body);
  const [editImages,  setEditImages]  = useState<string[]>(comment.images ?? []);
  const [editLoading, setEditLoading] = useState(false);

  const canEdit = currentAuthor.id !== null && currentAuthor.id === comment.author_id;

  const submitEdit = async () => {
    if ((!editText.trim() && editImages.length === 0) || editLoading) return;
    setEditLoading(true);
    await fetch(`/api/tasks/${taskId}/comments/${comment.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: editText, images: editImages }),
    });
    setEditLoading(false);
    setIsEditing(false);
    onRefresh();
  };

  const cancelEdit = () => {
    setEditText(comment.body);
    setEditImages(comment.images ?? []);
    setIsEditing(false);
  };

  const submitReply = async () => {
    if ((!replyText.trim() && replyImages.length === 0) || replyLoading) return;
    setReplyLoading(true);
    await fetch(`/api/tasks/${taskId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: replyText,
        images: replyImages,
        parent_comment_id: comment.id,
        author_id: currentAuthor.id,
        author_name: currentAuthor.name || 'משתמש',
      }),
    });
    setReplyLoading(false);
    setReplyText('');
    setReplyImages([]);
    setReplyOpen(false);
    onRefresh();
  };

  const addReplyImage = (dataUrl: string) =>
    setReplyImages(prev => [...prev, dataUrl].slice(0, 5));

  return (
    <div className={`flex flex-col gap-1 ${depth > 0 ? 'mr-6 border-r-2 border-blue-100 pr-3' : ''}`}>
      <div className={`rounded-xl p-3 ${depth === 0 ? 'bg-gray-50 border border-gray-100' : 'bg-white border border-gray-100'}`}>
        <div className="flex items-center gap-2 mb-2">
          <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
            {(comment.author_name || '?')[0]}
          </div>
          <span className="text-xs font-semibold text-gray-800">{comment.author_name || 'משתמש'}</span>
          <span className="text-xs text-gray-400 mr-auto">{fmtTimestamp(comment.created_at)}</span>
          {canEdit && !isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="text-gray-300 hover:text-gray-500 p-0.5 rounded transition-colors"
              title="ערוך תגובה"
            >
              <Pencil size={12} />
            </button>
          )}
        </div>

        {isEditing ? (
          <div className="flex flex-col gap-2">
            <MentionTextarea
              value={editText}
              onChange={setEditText}
              onSubmit={submitEdit}
              placeholder="ערוך תגובה..."
              rows={2}
              users={users}
              autoFocus
              onImagePaste={img => setEditImages(prev => [...prev, img].slice(0, 5))}
            />
            <ImageStrip
              images={editImages}
              onRemove={i => setEditImages(prev => prev.filter((_, j) => j !== i))}
            />
            <div className="flex items-center gap-2 justify-end">
              <button
                onClick={cancelEdit}
                disabled={editLoading}
                className="text-xs text-gray-400 hover:text-gray-600 px-2 py-1 disabled:opacity-40"
              >
                ביטול
              </button>
              <button
                onClick={submitEdit}
                disabled={editLoading || (!editText.trim() && editImages.length === 0)}
                className="flex items-center gap-1 text-xs bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg disabled:opacity-40"
              >
                {editLoading
                  ? <span className="w-2.5 h-2.5 border border-white border-t-transparent rounded-full animate-spin" />
                  : <Check size={11} />}
                שמור
              </button>
            </div>
          </div>
        ) : (
          <>
            {comment.body && (
              <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{renderBody(comment.body)}</p>
            )}
            <CommentImages images={comment.images} />
          </>
        )}

        {!isEditing && depth === 0 && (
          <button
            onClick={() => setReplyOpen(!replyOpen)}
            className="mt-2 text-xs text-gray-400 hover:text-blue-500 flex items-center gap-1"
          >
            <Reply size={12} /> השב
          </button>
        )}
      </div>

      {replyOpen && (
        <div className="flex gap-2 mr-6 items-start">
          <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-1.5">
            {(currentAuthor.name || '?')[0]}
          </div>
          <div className="flex-1">
            <MentionTextarea
              value={replyText}
              onChange={setReplyText}
              onSubmit={submitReply}
              placeholder="כתוב תשובה... (@ לתיוג, הדבק תמונה)"
              rows={1}
              users={users}
              autoFocus
              onImagePaste={addReplyImage}
            />
            <ImageStrip images={replyImages} onRemove={i => setReplyImages(prev => prev.filter((_, j) => j !== i))} />
          </div>
          <button
            onClick={submitReply}
            disabled={replyLoading || (!replyText.trim() && replyImages.length === 0)}
            className="bg-blue-500 text-white text-xs px-3 py-1.5 rounded-lg hover:bg-blue-600 flex-shrink-0 mt-0.5 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
          >
            {replyLoading && <span className="w-2.5 h-2.5 border border-white border-t-transparent rounded-full animate-spin" />}
            שלח
          </button>
          <button onClick={() => setReplyOpen(false)} disabled={replyLoading} className="text-xs text-gray-400 hover:text-gray-600 flex-shrink-0 mt-1.5 disabled:opacity-40">ביטול</button>
        </div>
      )}

      {comment.replies?.map(r => (
        <CommentItem key={r.id} comment={r} taskId={taskId} onRefresh={onRefresh} depth={depth + 1} currentAuthor={currentAuthor} users={users} />
      ))}
    </div>
  );
}

// ── Main CommentThread ────────────────────────────────────────────────────────
export default function CommentThread({ taskId, comments, onRefresh }: {
  taskId: string;
  comments: Comment[];
  onRefresh: () => void;
}) {
  const { user } = useCurrentUser();
  const [newComment,     setNewComment]     = useState('');
  const [pendingImages,  setPendingImages]  = useState<string[]>([]);
  const [submitLoading,  setSubmitLoading]  = useState(false);
  const [users,          setUsers]          = useState<MentionUser[]>([]);

  useEffect(() => {
    fetch('/api/users')
      .then(r => r.json())
      .then((data: Array<{ id: number; name: string }>) =>
        setUsers(data.map(u => ({ id: u.id, name: u.name })))
      );
  }, []);

  const author = { id: user?.id ?? null, name: user?.name ?? 'משתמש' };

  const addPendingImage = (dataUrl: string) =>
    setPendingImages(prev => [...prev, dataUrl].slice(0, 5));

  const submit = async () => {
    if ((!newComment.trim() && pendingImages.length === 0) || submitLoading) return;
    setSubmitLoading(true);
    await fetch(`/api/tasks/${taskId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: newComment,
        images: pendingImages,
        author_id: author.id,
        author_name: author.name,
      }),
    });
    setSubmitLoading(false);
    setNewComment('');
    setPendingImages([]);
    onRefresh();
  };

  const totalCount = comments.length + comments.reduce((s, c) => s + (c.replies?.length ?? 0), 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <MessageSquare size={16} className="text-gray-400" />
        <span className="text-sm font-semibold text-gray-700">תגובות</span>
        {totalCount > 0 && (
          <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{totalCount}</span>
        )}
      </div>

      <div className="flex flex-col gap-2 bg-gray-50 rounded-xl p-3 border border-gray-100">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-5 h-5 rounded-full bg-blue-200 text-blue-800 flex items-center justify-center text-xs font-bold flex-shrink-0">
            {author.name[0]}
          </div>
          <span className="text-xs font-medium text-gray-600">{author.name}</span>
        </div>
        <MentionTextarea
          value={newComment}
          onChange={setNewComment}
          onSubmit={submit}
          placeholder="כתוב תגובה... (@ לתיוג, Enter לשליחה, הדבק תמונה עם Ctrl+V)"
          rows={2}
          users={users}
          onImagePaste={addPendingImage}
        />
        <ImageStrip
          images={pendingImages}
          onRemove={i => setPendingImages(prev => prev.filter((_, j) => j !== i))}
        />
        <div className="flex justify-end">
          <button
            onClick={submit}
            disabled={(!newComment.trim() && pendingImages.length === 0) || submitLoading}
            className="bg-blue-500 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {submitLoading && <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />}
            שלח
          </button>
        </div>
      </div>

      {comments.length === 0 ? (
        <p className="text-xs text-gray-400 text-center py-3">אין תגובות עדיין</p>
      ) : (
        <div className="flex flex-col gap-3">
          {comments.slice().reverse().map(c => (
            <CommentItem key={c.id} comment={c} taskId={taskId} onRefresh={onRefresh} currentAuthor={author} users={users} />
          ))}
        </div>
      )}
    </div>
  );
}
