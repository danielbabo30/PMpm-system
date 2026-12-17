'use client';

import { useRef, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

interface MentionUser { id: number; name: string }

interface Props {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
}

function toEditorHtml(text: string): string {
  if (!text) return '';
  const isHtml = /<[a-zA-Z]/.test(text);
  if (isHtml) {
    return text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');
  }
  return text
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />')
    .replace(/\n/g, '<br>');
}

const COLORS = [
  { label: 'שחור',  value: '#111827' },
  { label: 'אפור',  value: '#6b7280' },
  { label: 'כחול',  value: '#2563eb' },
  { label: 'ירוק',  value: '#16a34a' },
  { label: 'אדום',  value: '#dc2626' },
  { label: 'כתום',  value: '#ea580c' },
  { label: 'סגול',  value: '#7c3aed' },
];

const URL_RE = /(https?:\/\/[^\s<>"]+)/g;

export default function DescriptionEditor({ value, onChange, onBlur, placeholder }: Props) {
  const editorRef    = useRef<HTMLDivElement>(null);
  const isFocused    = useRef(false);
  const lastHtml     = useRef<string>('');
  const savedRange   = useRef<Range | null>(null);

  const [uploading, setUploading]     = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [colorOpen, setColorOpen]     = useState(false);
  const [linkOpen, setLinkOpen]       = useState(false);
  const [linkUrl, setLinkUrl]         = useState('');
  const [listOpen, setListOpen]       = useState(false);
  const [users, setUsers]             = useState<MentionUser[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionPos, setMentionPos]     = useState({ top: 0, left: 0 });

  const colorRef     = useRef<HTMLDivElement>(null);
  const linkRef      = useRef<HTMLDivElement>(null);
  const listRef      = useRef<HTMLDivElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (colorOpen && !colorRef.current?.contains(e.target as Node)) setColorOpen(false);
      if (linkOpen  && !linkRef.current?.contains(e.target as Node))  setLinkOpen(false);
      if (listOpen  && !listRef.current?.contains(e.target as Node))  setListOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [colorOpen, linkOpen, listOpen]);

  useEffect(() => {
    if (linkOpen) setTimeout(() => linkInputRef.current?.focus(), 30);
  }, [linkOpen]);

  // Fetch users for @mentions
  useEffect(() => {
    fetch('/api/users')
      .then(r => r.json())
      .then((data: { id: number; name: string }[]) => setUsers(data.map(u => ({ id: u.id, name: u.name }))))
      .catch(() => {});
  }, []);

  // Sync external value → editor DOM (only when not focused)
  useEffect(() => {
    if (!editorRef.current || isFocused.current) return;
    const html = toEditorHtml(value ?? '');
    if (html === lastHtml.current) return;
    editorRef.current.innerHTML = html;
    lastHtml.current = html;
  }, [value]);

  const emitChange = () => {
    if (!editorRef.current) return;
    let html = editorRef.current.innerHTML;
    if (html === '<br>') html = '';
    lastHtml.current = html;
    onChange(html);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) savedRange.current = sel.getRangeAt(0).cloneRange();
  };

  // ── @Mention ──────────────────────────────────────────────────────────────────

  const handleKeyUpWithMention = () => {
    saveSelection();
    if (!users.length) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) { setMentionQuery(null); return; }
    // Get text content from start of editor to cursor
    const range = sel.getRangeAt(0).cloneRange();
    if (!editorRef.current) return;
    range.setStart(editorRef.current, 0);
    const textBefore = range.toString();
    const m = textBefore.match(/@([^\s@]*)$/);
    if (!m) { setMentionQuery(null); return; }
    setMentionQuery(m[1]);
    // Position dropdown near cursor
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    const editorRect = editorRef.current.getBoundingClientRect();
    setMentionPos({
      top:  rect.bottom - editorRect.top + 4,
      left: Math.max(0, rect.left - editorRect.left),
    });
  };

  const pickMention = (name: string) => {
    editorRef.current?.focus();
    if (savedRange.current) {
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const container = range.startContainer;
    if (container.nodeType === Node.TEXT_NODE) {
      const text = container.textContent ?? '';
      const offset = range.startOffset;
      const before = text.slice(0, offset);
      const atIdx = before.lastIndexOf('@');
      if (atIdx >= 0) {
        range.setStart(container, atIdx);
        range.deleteContents();
        const node = document.createTextNode(`@[${name}] `);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        savedRange.current = range.cloneRange();
      }
    }
    emitChange();
    setMentionQuery(null);
  };

  const filteredMentionUsers = mentionQuery !== null
    ? users.filter(u => u.name.includes(mentionQuery)).slice(0, 6)
    : [];

  const restoreAndFocus = () => {
    editorRef.current?.focus();
    if (savedRange.current) {
      const sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(savedRange.current); }
    }
  };

  // ── Link ─────────────────────────────────────────────────────────────────────

  const confirmLink = () => {
    const url = linkUrl.trim();
    if (!url) { setLinkOpen(false); return; }
    const fullUrl = url.startsWith('http') ? url : `https://${url}`;
    restoreAndFocus();
    const sel = window.getSelection();
    const hasSelection = sel && sel.rangeCount > 0 && !sel.isCollapsed;
    if (hasSelection) {
      document.execCommand('createLink', false, fullUrl);
    } else {
      const a = document.createElement('a');
      a.href = fullUrl;
      a.textContent = fullUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const range = sel?.getRangeAt(0);
      if (range) {
        range.insertNode(a);
        range.setStartAfter(a);
        range.collapse(true);
        sel?.removeAllRanges();
        sel?.addRange(range);
      } else {
        editorRef.current?.appendChild(a);
      }
    }
    editorRef.current?.querySelectorAll('a:not([target])').forEach(el => {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    });
    emitChange();
    setLinkOpen(false);
    setLinkUrl('');
  };

  // ── Color ─────────────────────────────────────────────────────────────────────

  const handleColor = (color: string) => {
    setColorOpen(false);
    restoreAndFocus();
    document.execCommand('foreColor', false, color);
    emitChange();
  };

  // ── Lists ─────────────────────────────────────────────────────────────────────

  const handleOrderedList = () => {
    setListOpen(false);
    restoreAndFocus();
    document.execCommand('insertOrderedList', false);
    emitChange();
  };

  const handleBulletList = () => {
    setListOpen(false);
    restoreAndFocus();
    document.execCommand('insertUnorderedList', false);
    emitChange();
  };

  const handleChecklist = () => {
    setListOpen(false);
    restoreAndFocus();

    const chk = document.createElement('span');
    chk.className = 'chk';
    chk.setAttribute('contenteditable', 'false');
    chk.setAttribute('data-checked', 'false');

    const li = document.createElement('li');
    li.appendChild(chk);
    li.appendChild(document.createTextNode(' '));

    const ul = document.createElement('ul');
    ul.className = 'desc-checklist';
    ul.appendChild(li);

    const sel = window.getSelection();
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    if (range) {
      range.deleteContents();
      range.insertNode(ul);
      // Place cursor inside the li, after the chk span
      const textNode = li.lastChild as Text;
      const newRange = document.createRange();
      newRange.setStart(textNode, 1);
      newRange.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(newRange);
    } else {
      editorRef.current?.appendChild(ul);
    }
    emitChange();
  };

  // Toggle checklist item on click
  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.classList.contains('chk')) {
      const checked = target.getAttribute('data-checked') === 'true';
      target.setAttribute('data-checked', String(!checked));
      emitChange();
    }
  };

  // ── Image upload ──────────────────────────────────────────────────────────────

  const uploadFile = async (file: File): Promise<string | null> => {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setUploadError(d.error || 'העלאת התמונה נכשלה'); return null; }
      return d.url as string;
    } catch {
      setUploadError('העלאת התמונה נכשלה');
      return null;
    }
  };

  const insertImageAtCursor = (url: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'תמונה';
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(img);
      range.setStartAfter(img);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      editorRef.current.appendChild(img);
    }
    emitChange();
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    // Image paste
    const imgItem = Array.from(e.clipboardData.items).find(i => i.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      setUploadError('');
      const file = imgItem.getAsFile();
      if (!file) return;
      setUploading(true);
      const url = await uploadFile(file);
      setUploading(false);
      if (url) insertImageAtCursor(url);
      return;
    }

    // Auto-link plain-text URLs (only when clipboard has no rich HTML)
    const hasHtml = e.clipboardData.types.includes('text/html');
    if (!hasHtml) {
      const text = e.clipboardData.getData('text/plain');
      URL_RE.lastIndex = 0;
      if (URL_RE.test(text)) {
        e.preventDefault();
        URL_RE.lastIndex = 0;
        const html = text.replace(URL_RE, url =>
          `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`,
        );
        document.execCommand('insertHTML', false, html);
        emitChange();
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    const file = Array.from(e.dataTransfer.files).find(f => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    setUploadError('');
    setUploading(true);
    const url = await uploadFile(file);
    setUploading(false);
    if (url) insertImageAtCursor(url);
  };

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-1.5">
      {/* Toolbar */}
      <div className="flex items-center gap-0.5 border border-gray-200 rounded-lg px-2 py-1 bg-gray-50">

        {/* Link */}
        <div ref={linkRef} className="relative">
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); saveSelection(); setColorOpen(false); setListOpen(false); setLinkOpen(o => !o); setLinkUrl(''); }}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded font-medium transition-colors ${linkOpen ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-200 text-gray-600'}`}
          >
            🔗 קישור
          </button>
          {linkOpen && (
            <div className="absolute top-full mt-1 right-0 z-50 bg-white border border-gray-200 rounded-xl shadow-lg p-3 flex gap-2 min-w-[260px]">
              <input
                ref={linkInputRef}
                type="url"
                value={linkUrl}
                onChange={e => setLinkUrl(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); confirmLink(); } if (e.key === 'Escape') setLinkOpen(false); }}
                placeholder="https://..."
                dir="ltr"
                className="flex-1 text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300"
              />
              <button type="button" onMouseDown={e => { e.preventDefault(); confirmLink(); }} className="text-xs bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg font-medium transition-colors">
                הוסף
              </button>
            </div>
          )}
        </div>

        <div className="w-px h-4 bg-gray-200 mx-0.5" />

        {/* Color */}
        <div ref={colorRef} className="relative">
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); saveSelection(); setLinkOpen(false); setListOpen(false); setColorOpen(o => !o); }}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded font-medium transition-colors ${colorOpen ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-200 text-gray-600'}`}
          >
            🎨 צבע
          </button>
          {colorOpen && (
            <div className="absolute top-full mt-1 right-0 z-50 bg-white border border-gray-200 rounded-xl shadow-lg p-2 flex gap-1.5">
              {COLORS.map(c => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onMouseDown={e => { e.preventDefault(); handleColor(c.value); }}
                  className="w-6 h-6 rounded-full border-2 border-white hover:scale-110 transition-transform shadow-sm ring-1 ring-gray-200"
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="w-px h-4 bg-gray-200 mx-0.5" />

        {/* List */}
        <div ref={listRef} className="relative">
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); saveSelection(); setLinkOpen(false); setColorOpen(false); setListOpen(o => !o); }}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded font-medium transition-colors ${listOpen ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-200 text-gray-600'}`}
          >
            ☰ רשימה
          </button>
          {listOpen && (
            <div className="absolute top-full mt-1 right-0 z-50 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-[140px]">
              <button type="button" onMouseDown={e => { e.preventDefault(); handleOrderedList(); }} className="w-full text-right px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                <span className="text-gray-400">1.</span> מספור
              </button>
              <button type="button" onMouseDown={e => { e.preventDefault(); handleBulletList(); }} className="w-full text-right px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                <span className="text-gray-400">•</span> נקודות
              </button>
              <button type="button" onMouseDown={e => { e.preventDefault(); handleChecklist(); }} className="w-full text-right px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full border-2 border-gray-300 inline-block" /> עיגולים
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Editor */}
      <div className="relative">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          dir="rtl"
          className="description-editor relative border rounded-lg px-3 py-2 text-sm min-h-[120px] max-h-[400px] overflow-y-auto focus:outline-none focus:ring-2 focus:ring-blue-300 w-full cursor-text leading-relaxed"
          data-placeholder={placeholder}
          onInput={emitChange}
          onFocus={() => { isFocused.current = true; }}
          onPaste={handlePaste}
          onDrop={handleDrop}
          onDragOver={e => e.preventDefault()}
          onKeyDown={e => {
            if (e.key !== 'Enter') return;
            // Check if cursor is inside a desc-checklist li
            const sel = window.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            const node = sel.getRangeAt(0).startContainer;
            const li = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node as Element)?.closest('li');
            const ul = li?.closest('ul.desc-checklist');
            if (!li || !ul) return;
            e.preventDefault();
            // If li is empty (only has the chk span + empty text), remove it and break out of list
            const liText = li.textContent?.replace(/^\s+/, '') ?? '';
            if (liText === '') {
              const newP = document.createElement('p');
              newP.appendChild(document.createElement('br'));
              ul.parentNode?.insertBefore(newP, ul.nextSibling);
              li.remove();
              if (ul.children.length === 0) ul.remove();
              const range = document.createRange();
              range.setStart(newP, 0);
              range.collapse(true);
              sel.removeAllRanges();
              sel.addRange(range);
            } else {
              // Insert new checklist li after current
              const chk = document.createElement('span');
              chk.className = 'chk';
              chk.setAttribute('contenteditable', 'false');
              chk.setAttribute('data-checked', 'false');
              const newLi = document.createElement('li');
              newLi.appendChild(chk);
              const textNode = document.createTextNode(' ');
              newLi.appendChild(textNode);
              li.insertAdjacentElement('afterend', newLi);
              const range = document.createRange();
              range.setStart(textNode, 1);
              range.collapse(true);
              sel.removeAllRanges();
              sel.addRange(range);
            }
            emitChange();
          }}
          onKeyUp={handleKeyUpWithMention}
          onMouseUp={() => { saveSelection(); setMentionQuery(null); }}
          onClick={handleEditorClick}
          onBlur={() => { isFocused.current = false; onBlur?.(); setTimeout(() => setMentionQuery(null), 150); }}
        />
        {filteredMentionUsers.length > 0 && (
          <div
            className="absolute z-50 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-[160px]"
            style={{ top: mentionPos.top, left: mentionPos.left }}
          >
            {filteredMentionUsers.map(u => (
              <button
                key={u.id}
                onMouseDown={e => { e.preventDefault(); pickMention(u.name); }}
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
        {uploading && (
          <div className="absolute inset-0 bg-white/80 rounded-lg flex items-center justify-center gap-2 text-blue-600 text-sm font-medium">
            <Loader2 size={16} className="animate-spin" />
            מעלה תמונה...
          </div>
        )}
      </div>

      {uploadError && <p className="text-xs text-red-500">{uploadError}</p>}
      <p className="text-xs text-gray-400">ניתן להדביק תמונות (Ctrl+V) או לגרור לתוך שדה התיאור</p>
    </div>
  );
}
