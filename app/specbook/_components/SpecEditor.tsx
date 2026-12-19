'use client';
// עורך תוכן (Tiptap) לאפיון קיים. נשמר כ-HTML; בשמירה נוצרת גרסה חדשה עם תיאור שינוי.
import { useEffect, useState } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { Node, Extension, mergeAttributes } from '@tiptap/core';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import { OrderedList } from '@tiptap/extension-list';

/** רשימה ממוספרת מרובת רמות (1 / 1.1 / 1.1.1) — מסומנת במחלקה outline ומעוצבת ב-CSS */
const OutlineList = OrderedList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      outline: { default: false, parseHTML: el => el.classList.contains('outline'), renderHTML: a => (a.outline ? { class: 'outline' } : {}) },
    };
  },
});

/** Tab/Shift+Tab בתוך רשימה: הזחה/הוצאה של תת סעיף. תמיד "נבלע" כדי שהדפדפן לא יעביר פוקוס (טבלה/כפתורים). */
const ListIndent = Extension.create({
  name: 'listIndent', priority: 200,
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => { if (!editor.isActive('listItem')) return false; editor.commands.sinkListItem('listItem'); return true; },
      'Shift-Tab': ({ editor }) => { if (!editor.isActive('listItem')) return false; editor.commands.liftListItem('listItem'); return true; },
    };
  },
});

const TEXT_COLORS = ['#111827', '#dc2626', '#ea580c', '#16a34a', '#2563eb', '#7c3aed', '#6b7280'];
const MARK_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e5e7eb'];

/** תפריט צבעים קטן: לוח צבעים + בחירה חופשית + איפוס */
function ColorMenu({ label, title, colors, onPick, onClear }: { label: React.ReactNode; title: string; colors: string[]; onPick: (c: string) => void; onClear: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-block">
      <button type="button" title={title} onMouseDown={e => e.preventDefault()} onClick={() => setOpen(o => !o)}
        className="px-2 py-1 rounded text-sm border border-transparent hover:bg-gray-100">{label} ▾</button>
      {open && (
        <div className="absolute z-20 top-full mt-1 right-0 bg-white border rounded-lg shadow-lg p-2 w-44" onMouseDown={e => e.preventDefault()}>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {colors.map(c => <button key={c} type="button" aria-label={c} onClick={() => { onPick(c); setOpen(false); }} className="w-6 h-6 rounded border border-gray-300" style={{ background: c }} />)}
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-600 mb-1">צבע אחר
            <input type="color" className="w-8 h-6 p-0 border-0 bg-transparent" onChange={e => onPick(e.target.value)} /></label>
          <button type="button" className="text-xs text-blue-600" onClick={() => { onClear(); setOpen(false); }}>בלי צבע</button>
        </div>
      )}
    </span>
  );
}
import { btnGhost, btnPrimary, inputCls } from './shared';

/** בלוק אפיון מוטמע: לא ניתן לעריכה כאן (atom); התוכן מוצג מהאפיון המקורי בזמן הצגה */
const SpecEmbed = Node.create({
  name: 'specEmbed', group: 'block', atom: true, selectable: true, draggable: true,
  addAttributes() {
    return {
      slug: { default: '', parseHTML: el => el.getAttribute('data-spec-embed'), renderHTML: a => ({ 'data-spec-embed': a.slug }) },
      title: { default: '', parseHTML: el => el.getAttribute('data-title'), renderHTML: a => ({ 'data-title': a.title }) },
    };
  },
  parseHTML() { return [{ tag: 'div[data-spec-embed]' }]; },
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'spec-embed-placeholder', contenteditable: 'false' }), `📎 אפיון מוטמע: ${node.attrs.title || node.attrs.slug} — מוצג מהמקור, לעריכה היכנסו לאפיון המקורי`];
  },
});

const B = ({ on, active, children, title, disabled }: { on: () => void; active?: boolean; children: React.ReactNode; title: string; disabled?: boolean }) => (
  <button type="button" title={title} disabled={disabled} onMouseDown={e => e.preventDefault()} onClick={on}
    className={`px-2 py-1 rounded text-sm border ${active ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-transparent hover:bg-gray-100'} disabled:opacity-30`}>{children}</button>
);

function Toolbar({ ed, onExternal, onInternal, onEmbed }: { ed: Editor; onExternal: () => void; onInternal: () => void; onEmbed: () => void }) {
  const c = () => ed.chain().focus();
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b bg-gray-50 px-2 py-1.5 sticky top-14 z-10 rounded-t-xl">
      <B title="מודגש" on={() => c().toggleBold().run()} active={ed.isActive('bold')}><b>B</b></B>
      <B title="נטוי" on={() => c().toggleItalic().run()} active={ed.isActive('italic')}><i>I</i></B>
      <B title="קו תחתון" on={() => c().toggleUnderline().run()} active={ed.isActive('underline')}><u>U</u></B>
      <ColorMenu title="צבע טקסט" label={<span style={{ color: ed.getAttributes('textStyle').color ?? '#dc2626' }}>A</span>} colors={TEXT_COLORS}
        onPick={col => c().setColor(col).run()} onClear={() => c().unsetColor().run()} />
      <ColorMenu title="סימון טקסט (מרקר)" label={<span className="px-1 rounded" style={{ background: ed.getAttributes('highlight').color ?? '#fef08a' }}>סימון</span>} colors={MARK_COLORS}
        onPick={col => c().setHighlight({ color: col }).run()} onClear={() => c().unsetHighlight().run()} />
      <span className="w-px h-5 bg-gray-300 mx-1" />
      {[1, 2, 3].map(l => <B key={l} title={`כותרת ${l}`} on={() => c().toggleHeading({ level: l as 1 | 2 | 3 }).run()} active={ed.isActive('heading', { level: l })}>H{l}</B>)}
      <B title="פסקה" on={() => c().setParagraph().run()} active={ed.isActive('paragraph')}>¶</B>
      <span className="w-px h-5 bg-gray-300 mx-1" />
      <B title="רשימה" on={() => c().toggleBulletList().run()} active={ed.isActive('bulletList')}>• רשימה</B>
      <B title="רשימה ממוספרת" on={() => c().toggleOrderedList().run()} active={ed.isActive('orderedList')}>1. רשימה</B>
      <B title="ספירה עם תתי סעיפים (1 / 1.1 / 1.1.1)" active={ed.isActive('orderedList', { outline: true })}
        on={() => { if (!ed.isActive('orderedList')) c().toggleOrderedList().updateAttributes('orderedList', { outline: true }).run(); else c().updateAttributes('orderedList', { outline: !ed.isActive('orderedList', { outline: true }) }).run(); }}>1.1 ספירה</B>
      <B title="הזחה — הפיכה לתת סעיף (Tab)" on={() => c().sinkListItem('listItem').run()} disabled={!ed.can().sinkListItem('listItem')}>→ תת סעיף</B>
      <B title="הוצאה מתת סעיף (Shift+Tab)" on={() => c().liftListItem('listItem').run()} disabled={!ed.can().liftListItem('listItem')}>← הוצא</B>
      <span className="w-px h-5 bg-gray-300 mx-1" />
      <B title="קישור חיצוני (כתובת אתר)" on={onExternal} active={ed.isActive('link') && !String(ed.getAttributes('link').href ?? '').startsWith('/specbook/')}>🔗 קישור</B>
      <B title="קישור לאפיון אחר במערכת" on={onInternal}>📄 לאפיון</B>
      <B title="הטמעת תוכן של אפיון אחר (תצוגה בלבד, מתעדכן מהמקור)" on={onEmbed}>📎 הטמע אפיון</B>
      <B title="הסרת קישור" on={() => c().extendMarkRange('link').unsetLink().run()} disabled={!ed.isActive('link')}>הסר קישור</B>
      <span className="w-px h-5 bg-gray-300 mx-1" />
      <B title="הוספת טבלה" on={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>טבלה +</B>
      <B title="הוספת שורה" on={() => c().addRowAfter().run()} disabled={!ed.can().addRowAfter()}>שורה +</B>
      <B title="הוספת עמודה" on={() => c().addColumnAfter().run()} disabled={!ed.can().addColumnAfter()}>עמודה +</B>
      <B title="מחיקת שורה" on={() => c().deleteRow().run()} disabled={!ed.can().deleteRow()}>שורה −</B>
      <B title="מחיקת עמודה" on={() => c().deleteColumn().run()} disabled={!ed.can().deleteColumn()}>עמודה −</B>
      <B title="מחיקת טבלה" on={() => c().deleteTable().run()} disabled={!ed.can().deleteTable()}>מחק טבלה</B>
      <span className="w-px h-5 bg-gray-300 mx-1" />
      <B title="ביטול" on={() => c().undo().run()} disabled={!ed.can().undo()}>↶</B>
      <B title="שחזור" on={() => c().redo().run()} disabled={!ed.can().redo()}>↷</B>
    </div>
  );
}

export default function SpecEditor({ slug, initialHtml, onCancel, onSaved }: { slug: string; initialHtml: string; onCancel: () => void; onSaved: () => void }) {
  const [picker, setPicker] = useState<'external' | 'internal' | 'embed' | null>(null);
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true, // כדי שכפתורי סרגל הכלים (פעיל/מושבת) יתעדכנו לפי מיקום הסמן
    extensions: [StarterKit.configure({ link: { openOnClick: false }, orderedList: false }), OutlineList, ListIndent, TextStyle, Color, Highlight.configure({ multicolor: true }), Table.configure({ resizable: false }), TableRow, TableHeader, TableCell, Image, SpecEmbed],
    content: initialHtml,
    editorProps: { attributes: { dir: 'rtl', class: 'spec-doc spec-editor focus:outline-none min-h-[400px] p-8' } },
  });

  const save = async () => {
    if (!editor) return;
    setBusy(true); setErr('');
    const r = await fetch(`/api/specbook/${slug}/content`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ html: editor.getHTML(), note }) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? 'שגיאה בשמירה');
    onSaved();
  };

  return (
    <div className="bg-white border rounded-xl min-w-0">
      {editor && <Toolbar ed={editor} onExternal={() => setPicker('external')} onInternal={() => setPicker('internal')} onEmbed={() => setPicker('embed')} />}
      {picker && editor && <LinkPicker mode={picker} editor={editor} selfSlug={slug} onClose={() => setPicker(null)} />}
      <EditorContent editor={editor} />
      <div className="border-t p-4 bg-gray-50 rounded-b-xl space-y-2">
        <p className="text-sm text-gray-600">השינויים יזוהו ויירשמו אוטומטית בטבלת השינויים, יחד עם התאריך.</p>
        <label className="block text-sm font-medium">הערה נוספת (אופציונלי)
          <textarea className={inputCls + ' mt-1 font-normal'} rows={2} value={note} onChange={e => setNote(e.target.value)} />
        </label>
        <p className="text-xs text-gray-500">קישורים ל-[[slug]] נשמרים כטקסט ומומרים לקישורים בתצוגה. השמירה יוצרת גרסה חדשה.</p>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2"><button className={btnPrimary} disabled={busy} onClick={save}>{busy ? 'שומר…' : 'שמור כגרסה חדשה'}</button><button className={btnGhost} onClick={onCancel}>ביטול</button></div>
      </div>
    </div>
  );
}

/** חלון הוספת קישור: חיצוני (כתובת) או פנימי (בחירת אפיון מהמערכת) */
function LinkPicker({ mode, editor, selfSlug, onClose }: { mode: 'external' | 'internal' | 'embed'; editor: Editor; selfSlug: string; onClose: () => void }) {
  const hasSel = !editor.state.selection.empty;
  const existing = String(editor.getAttributes('link').href ?? '');
  const [url, setUrl] = useState(mode === 'external' && !existing.startsWith('/specbook/') ? existing : 'https://');
  const [text, setText] = useState('');
  const [q, setQ] = useState(''); const [list, setList] = useState<{ slug: string; title: string; type: string }[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => { if (mode !== 'external') fetch('/api/specbook').then(r => r.json()).then(d => setList((d.items ?? []).filter((x: { slug: string }) => x.slug !== selfSlug))); }, [mode, selfSlug]);

  const applyExternal = () => {
    const u = url.trim();
    if (!/^(https?:\/\/|mailto:)/i.test(u)) return setErr('הכתובת חייבת להתחיל ב-https:// או http://');
    const c = editor.chain().focus();
    if (hasSel || editor.isActive('link')) c.extendMarkRange('link').setLink({ href: u, target: '_blank' }).run();
    else c.insertContent({ type: 'text', text: text.trim() || u, marks: [{ type: 'link', attrs: { href: u, target: '_blank' } }] }).run();
    onClose();
  };
  const applyEmbed = (slug: string, title: string) => {
    editor.chain().focus().insertContent({ type: 'specEmbed', attrs: { slug, title } }).run();
    onClose();
  };
  const applyInternal = (slug: string, title: string) => {
    const href = `/specbook/${slug}`;
    const c = editor.chain().focus();
    if (hasSel || editor.isActive('link')) c.extendMarkRange('link').setLink({ href, target: '_self' }).run();
    else c.insertContent({ type: 'text', text: title, marks: [{ type: 'link', attrs: { href, target: '_self' } }] }).run();
    onClose();
  };
  const shown = list.filter(x => !q.trim() || (x.title + ' ' + x.slug).toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-3">
        <h2 className="text-lg font-bold">{mode === 'external' ? 'קישור חיצוני' : mode === 'embed' ? 'הטמעת אפיון' : 'קישור לאפיון במערכת'}</h2>
        <p className="text-xs text-gray-500">{mode === 'embed' ? 'תוכן האפיון שתבחרו יוצג כאן בתצוגה בלבד. עריכה מתבצעת באפיון המקורי, וכל שינוי בו יופיע גם כאן.' : hasSel ? 'הקישור יחול על הטקסט המסומן.' : 'לא סומן טקסט — ייווצר קישור חדש בנקודת הסמן.'}</p>
        {mode === 'external' ? (
          <>
            <label className="block text-sm">כתובת<input className={inputCls} dir="ltr" value={url} onChange={e => setUrl(e.target.value)} autoFocus onKeyDown={e => e.key === 'Enter' && applyExternal()} /></label>
            {!hasSel && !editor.isActive('link') && <label className="block text-sm">טקסט הקישור (אופציונלי)<input className={inputCls} value={text} onChange={e => setText(e.target.value)} /></label>}
            {err && <p className="text-sm text-red-600">{err}</p>}
            <div className="flex gap-2"><button className={btnPrimary} onClick={applyExternal}>הוסף קישור</button><button className={btnGhost} onClick={onClose}>ביטול</button></div>
          </>
        ) : (
          <>
            <input className={inputCls} placeholder="חיפוש אפיון…" value={q} onChange={e => setQ(e.target.value)} autoFocus />
            <ul className="max-h-64 overflow-y-auto border rounded-lg divide-y">
              {!shown.length && <li className="p-3 text-sm text-gray-400">לא נמצאו אפיונים</li>}
              {shown.map(x => (
                <li key={x.slug}><button className="w-full text-right p-2.5 hover:bg-blue-50 text-sm" onClick={() => (mode === 'embed' ? applyEmbed : applyInternal)(x.slug, x.title)}>
                  {x.title}<div className="font-mono text-[11px] text-gray-400" dir="ltr">{x.slug}</div></button></li>
              ))}
            </ul>
            <button className={btnGhost} onClick={onClose}>ביטול</button>
          </>
        )}
      </div>
    </div>
  );
}
