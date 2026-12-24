'use client';
// עורך תוכן (Tiptap) לאפיון קיים. נשמר כ-HTML; בשמירה נוצרת גרסה חדשה עם תיאור שינוי.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { Node, Extension, mergeAttributes } from '@tiptap/core';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import { OrderedList, BulletList } from '@tiptap/extension-list';

/** סגנון רשימה (תבליט/ספירה) — נשמר כ-data-lt ומעוצב ב-CSS; outline = ספירה מרובת רמות (1 / 1.1 / 1.1.1) */
const ltAttr = { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-lt') ?? '', renderHTML: (a: Record<string, any>) => (a.lt ? { 'data-lt': a.lt } : {}) };
const OutlineList = OrderedList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      outline: { default: false, parseHTML: el => el.classList.contains('outline'), renderHTML: a => (a.outline ? { class: 'outline' } : {}) },
      lt: ltAttr,
    };
  },
});
const StyledBulletList = BulletList.extend({ addAttributes() { return { ...this.parent?.(), lt: ltAttr }; } });

/** תא עם צבע רקע (כמו "הצללה" ב-Word) */
const bgAttr = { default: null, parseHTML: (el: HTMLElement) => el.style.backgroundColor || null, renderHTML: (a: Record<string, any>) => (a.backgroundColor ? { style: `background-color: ${a.backgroundColor}` } : {}) };
const BgCell = TableCell.extend({ addAttributes() { return { ...this.parent?.(), backgroundColor: bgAttr }; } });
const BgHeader = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), backgroundColor: bgAttr }; } });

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
      // סעיפים נבחרים (כותרות) — ריק = כל האפיון
      sections: {
        default: [] as string[],
        parseHTML: el => { try { const v = JSON.parse(decodeURIComponent(el.getAttribute('data-sections') ?? '[]')); return Array.isArray(v) ? v : []; } catch { return []; } },
        renderHTML: a => (a.sections?.length ? { 'data-sections': encodeURIComponent(JSON.stringify(a.sections)) } : {}),
      },
    };
  },
  parseHTML() { return [{ tag: 'div[data-spec-embed]' }]; },
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'spec-embed-placeholder', contenteditable: 'false' }), `📎 אפיון מוטמע: ${node.attrs.title || node.attrs.slug}${node.attrs.sections?.length ? ` — סעיפים: ${node.attrs.sections.join(' · ')}` : ' — כל האפיון'} (מוצג מהמקור; לעריכה היכנסו לאפיון המקורי)`];
  },
});

const B = ({ on, active, children, title, disabled }: { on: () => void; active?: boolean; children: React.ReactNode; title: string; disabled?: boolean }) => (
  <button type="button" title={title} disabled={disabled} onMouseDown={e => e.preventDefault()} onClick={on}
    className={`px-2 py-1 rounded text-sm border ${active ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-transparent hover:bg-gray-100'} disabled:opacity-30`}>{children}</button>
);

/** תפריט נפתח כללי (נסגר בלחיצה בחוץ) */
function Menu({ label, title, children, width = 'w-56' }: { label: React.ReactNode; title: string; children: (close: () => void) => React.ReactNode; width?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-block">
      <button type="button" title={title} onMouseDown={e => e.preventDefault()} onClick={() => setOpen(o => !o)}
        className={`px-2 py-1 rounded text-sm border ${open ? 'bg-gray-100 border-gray-300' : 'border-transparent hover:bg-gray-100'}`}>{label} ▾</button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onMouseDown={e => { e.preventDefault(); setOpen(false); }} />
          <div className={`absolute z-20 top-full mt-1 right-0 bg-white border rounded-lg shadow-lg p-1 ${width}`} onMouseDown={e => e.preventDefault()}>{children(() => setOpen(false))}</div>
        </>
      )}
    </span>
  );
}
const Item = ({ on, active, children }: { on: () => void; active?: boolean; children: React.ReactNode }) => (
  <button type="button" onClick={on} className={`w-full text-right px-3 py-1.5 rounded hover:bg-blue-50 ${active ? 'bg-blue-50 text-blue-700' : ''}`}>{children}</button>
);
const Sep = () => <span className="w-px h-5 bg-gray-300 mx-1" />;

/** סגנונות (כמו ב-Word): טקסט רגיל + כותרות ברמות 1–6 */
const HEADING_PREVIEW = ['text-2xl font-bold', 'text-xl font-bold', 'text-lg font-semibold', 'text-base font-semibold', 'text-sm font-semibold', 'text-xs font-semibold'];
function StyleMenu({ ed }: { ed: Editor }) {
  const lvl = ([1, 2, 3, 4, 5, 6] as const).find(l => ed.isActive('heading', { level: l }));
  return (
    <Menu title="סגנון פסקה" label={<span className="inline-block min-w-[70px] text-right">{lvl ? `כותרת ${lvl}` : 'טקסט רגיל'}</span>} width="w-60">
      {close => (
        <>
          <Item active={!lvl} on={() => { ed.chain().focus().setParagraph().run(); close(); }}><span className="text-sm">טקסט רגיל</span></Item>
          <div className="px-3 pt-1.5 pb-0.5 text-[11px] text-gray-400">כותרת</div>
          {([1, 2, 3, 4, 5, 6] as const).map(l => (
            <Item key={l} active={lvl === l} on={() => { ed.chain().focus().setHeading({ level: l }).run(); close(); }}>
              <span className={HEADING_PREVIEW[l - 1]}>כותרת {l}</span>
            </Item>
          ))}
        </>
      )}
    </Menu>
  );
}

/** רשימות: תבליטים, ספירה, ספירה מרובת רמות (כמו ספריית הרשימות ב-Word) */
const BULLETS = [{ lt: '', g: '•', n: 'עיגול מלא' }, { lt: 'circle', g: '◦', n: 'עיגול ריק' }, { lt: 'square', g: '▪', n: 'ריבוע' }, { lt: 'dash', g: '–', n: 'מקף' }];
const NUMBERS = [{ lt: '', g: '1.  2.  3.', n: 'מספרים' }, { lt: 'heb', g: 'א.  ב.  ג.', n: 'אותיות עבריות' }, { lt: 'alpha', g: 'a.  b.  c.', n: 'אותיות לטיניות' }, { lt: 'roman', g: 'I.  II.  III.', n: 'ספרות רומיות' }];
function ListMenu({ ed }: { ed: Editor }) {
  const c = () => ed.chain().focus();
  const setBullet = (lt: string) => { if (!ed.isActive('bulletList')) c().toggleBulletList().run(); c().updateAttributes('bulletList', { lt }).run(); };
  const setNumber = (lt: string, outline: boolean) => { if (!ed.isActive('orderedList')) c().toggleOrderedList().run(); c().updateAttributes('orderedList', { lt, outline }).run(); };
  const off = () => { if (ed.isActive('bulletList')) c().toggleBulletList().run(); else if (ed.isActive('orderedList')) c().toggleOrderedList().run(); };
  return (
    <Menu title="רשימות ותבליטים" label={<span className={ed.isActive('bulletList') || ed.isActive('orderedList') ? 'text-blue-700' : ''}>☰ רשימה</span>} width="w-64">
      {close => (
        <>
          <div className="px-3 pt-1 pb-0.5 text-[11px] text-gray-400">תבליטים</div>
          {BULLETS.map(x => <Item key={x.n} active={ed.isActive('bulletList', { lt: x.lt })} on={() => { setBullet(x.lt); close(); }}><span className="inline-block w-12 text-gray-500">{x.g}</span>{x.n}</Item>)}
          <div className="px-3 pt-2 pb-0.5 text-[11px] text-gray-400">ספירה</div>
          {NUMBERS.map(x => <Item key={x.n} active={ed.isActive('orderedList', { lt: x.lt, outline: false })} on={() => { setNumber(x.lt, false); close(); }}><span className="inline-block w-20 text-gray-500" dir="ltr">{x.g}</span>{x.n}</Item>)}
          <div className="px-3 pt-2 pb-0.5 text-[11px] text-gray-400">רב-רמות (סעיפים ותתי סעיפים)</div>
          <Item active={ed.isActive('orderedList', { outline: true })} on={() => { setNumber('', true); close(); }}><span className="inline-block w-20 text-gray-500" dir="ltr">1. 1.1 1.1.1</span>סעיפים ממוספרים</Item>
          <div className="border-t my-1" />
          <Item on={() => { c().sinkListItem('listItem').run(); close(); }}>→ הזחה — תת סעיף (Tab)</Item>
          <Item on={() => { c().liftListItem('listItem').run(); close(); }}>← הוצאה מתת סעיף (Shift+Tab)</Item>
          <Item on={() => { off(); close(); }}>✕ ללא רשימה</Item>
        </>
      )}
    </Menu>
  );
}

/** בוחר גודל טבלה בגרירה על רשת (כמו Word) */
function TableGrid({ onPick }: { onPick: (rows: number, cols: number) => void }) {
  const [h, setH] = useState({ r: 0, c: 0 });
  return (
    <div className="p-2" dir="ltr">
      <div className="text-xs text-gray-600 mb-1.5 text-center" dir="rtl">{h.r ? `${h.r} שורות × ${h.c} עמודות` : 'בחרו גודל טבלה'}</div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: 'repeat(8, 1.35rem)' }} onMouseLeave={() => setH({ r: 0, c: 0 })}>
        {Array.from({ length: 48 }, (_, i) => { const r = Math.floor(i / 8) + 1, c = (i % 8) + 1; const on = r <= h.r && c <= h.c;
          return <button key={i} type="button" aria-label={`${r}x${c}`} onMouseEnter={() => setH({ r, c })} onClick={() => onPick(r, c)} className={`w-[1.35rem] h-[1.35rem] border ${on ? 'bg-blue-200 border-blue-500' : 'border-gray-300 bg-white'}`} />; })}
      </div>
    </div>
  );
}

const CELL_COLORS = ['#f3f4f6', '#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e5e7eb', '#ffffff'];

function Toolbar({ ed, onExternal, onInternal, onEmbed, onCode }: { ed: Editor; onExternal: () => void; onInternal: () => void; onEmbed: () => void; onCode: () => void }) {
  const c = () => ed.chain().focus();
  const inTable = ed.isActive('table');
  const embedSel = ed.isActive('specEmbed');
  return (
    <div className="border-b bg-gray-50 sticky top-14 z-10 rounded-t-xl">
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5">
        <B title="ביטול" on={() => c().undo().run()} disabled={!ed.can().undo()}>↶</B>
        <B title="שחזור" on={() => c().redo().run()} disabled={!ed.can().redo()}>↷</B>
        <Sep />
        <StyleMenu ed={ed} />
        <Sep />
        <B title="מודגש" on={() => c().toggleBold().run()} active={ed.isActive('bold')}><b>B</b></B>
        <B title="נטוי" on={() => c().toggleItalic().run()} active={ed.isActive('italic')}><i>I</i></B>
        <B title="קו תחתון" on={() => c().toggleUnderline().run()} active={ed.isActive('underline')}><u>U</u></B>
        <ColorMenu title="צבע טקסט" label={<span style={{ color: ed.getAttributes('textStyle').color ?? '#dc2626' }}>A</span>} colors={TEXT_COLORS}
          onPick={col => c().setColor(col).run()} onClear={() => c().unsetColor().run()} />
        <ColorMenu title="סימון טקסט (מרקר)" label={<span className="px-1 rounded" style={{ background: ed.getAttributes('highlight').color ?? '#fef08a' }}>סימון</span>} colors={MARK_COLORS}
          onPick={col => c().setHighlight({ color: col }).run()} onClear={() => c().unsetHighlight().run()} />
        <Sep />
        <ListMenu ed={ed} />
        <Menu title="הוספת טבלה" label="▦ טבלה" width="w-auto">
          {close => <TableGrid onPick={(r, cc) => { c().insertTable({ rows: r, cols: cc, withHeaderRow: true }).run(); close(); }} />}
        </Menu>
        <B title="הוספת בלוק קוד (נפתח חלון לכתיבת הקוד)" on={onCode} active={ed.isActive('codeBlock')}>{'</>'} קוד</B>
        <Sep />
        <B title="קישור חיצוני (כתובת אתר)" on={onExternal} active={ed.isActive('link') && !String(ed.getAttributes('link').href ?? '').startsWith('/specbook/')}>🔗 קישור</B>
        <B title="קישור לאפיון אחר במערכת" on={onInternal}>📄 לאפיון</B>
        <B title="הטמעת אפיון שלם או סעיפים ממנו (תצוגה בלבד, מתעדכן מהמקור)" on={onEmbed}>{embedSel ? '📎 שנה סעיפים' : '📎 הטמע'}</B>
        <B title="הסרת קישור" on={() => c().extendMarkRange('link').unsetLink().run()} disabled={!ed.isActive('link')}>הסר קישור</B>
      </div>
      {inTable && (
        <div className="flex flex-wrap items-center gap-0.5 px-2 py-1 border-t bg-blue-50/60 text-xs">
          <span className="text-blue-700 font-semibold px-1">כלי טבלה</span>
          <B title="הוספת שורה מעל" on={() => c().addRowBefore().run()} disabled={!ed.can().addRowBefore()}>↑ שורה מעל</B>
          <B title="הוספת שורה מתחת" on={() => c().addRowAfter().run()} disabled={!ed.can().addRowAfter()}>↓ שורה מתחת</B>
          <B title="הוספת עמודה מימין" on={() => c().addColumnBefore().run()} disabled={!ed.can().addColumnBefore()}>→ עמודה מימין</B>
          <B title="הוספת עמודה משמאל" on={() => c().addColumnAfter().run()} disabled={!ed.can().addColumnAfter()}>← עמודה משמאל</B>
          <Sep />
          <B title="מחיקת שורה" on={() => c().deleteRow().run()} disabled={!ed.can().deleteRow()}>מחק שורה</B>
          <B title="מחיקת עמודה" on={() => c().deleteColumn().run()} disabled={!ed.can().deleteColumn()}>מחק עמודה</B>
          <Sep />
          <B title="מיזוג תאים מסומנים (גררו עם העכבר לסימון כמה תאים)" on={() => c().mergeCells().run()} disabled={!ed.can().mergeCells()}>מזג תאים</B>
          <B title="פיצול תא ממוזג" on={() => c().splitCell().run()} disabled={!ed.can().splitCell()}>פצל תא</B>
          <B title="שורת כותרת (הדגשה) — הפעלה/כיבוי" on={() => c().toggleHeaderRow().run()}>שורת כותרת</B>
          <B title="עמודת כותרת — הפעלה/כיבוי" on={() => c().toggleHeaderColumn().run()}>עמודת כותרת</B>
          <ColorMenu title="צבע רקע לתא" label={<span>הצללה</span>} colors={CELL_COLORS}
            onPick={col => c().setCellAttribute('backgroundColor', col).run()} onClear={() => c().setCellAttribute('backgroundColor', null).run()} />
          <Sep />
          <B title="מחיקת הטבלה כולה" on={() => c().deleteTable().run()}>🗑 מחק טבלה</B>
        </div>
      )}
    </div>
  );
}

/** כפתורי השמירה מוצגים בעמודה הצדדית, מעל "פרטים" (פורטל אל #spec-save-slot) */
function SaveSlot({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => { setEl(document.getElementById('spec-save-slot')); }, []);
  return el ? createPortal(children, el) : null;
}

export default function SpecEditor({ slug, initialHtml, onCancel, onSaved }: { slug: string; initialHtml: string; onCancel: () => void; onSaved: () => void }) {
  const [picker, setPicker] = useState<'external' | 'internal' | 'embed' | null>(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true, // כדי שכפתורי סרגל הכלים (פעיל/מושבת) יתעדכנו לפי מיקום הסמן
    extensions: [StarterKit.configure({ link: { openOnClick: false }, orderedList: false, bulletList: false }), OutlineList, StyledBulletList, ListIndent, TextStyle, Color, Highlight.configure({ multicolor: true }), Table.configure({ resizable: true }), TableRow, BgHeader, BgCell, Image, SpecEmbed],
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
      <SaveSlot>
        <div className="bg-white border rounded-xl p-3 space-y-2 sticky top-16 z-20 shadow-sm">
          <button className={btnPrimary + ' w-full'} disabled={busy} onClick={save}>{busy ? 'שומר…' : 'שמור כגרסה חדשה'}</button>
          <button className={btnGhost + ' w-full'} onClick={onCancel}>ביטול</button>
          {err && <p className="text-sm text-red-600">{err}</p>}
        </div>
      </SaveSlot>
      {editor && <Toolbar ed={editor} onExternal={() => setPicker('external')} onInternal={() => setPicker('internal')} onEmbed={() => setPicker('embed')} onCode={() => setCodeOpen(true)} />}
      {codeOpen && editor && <CodeDialog editor={editor} onClose={() => setCodeOpen(false)} />}
      {picker && editor && <LinkPicker mode={picker} editor={editor} selfSlug={slug} onClose={() => setPicker(null)} />}
      <EditorContent editor={editor} />
      <div className="border-t p-4 bg-gray-50 rounded-b-xl space-y-2">
        <p className="text-sm text-gray-600">השינויים יזוהו ויירשמו אוטומטית בטבלת השינויים, יחד עם התאריך.</p>
        <label className="block text-sm font-medium">הערה נוספת (אופציונלי)
          <textarea className={inputCls + ' mt-1 font-normal'} rows={2} value={note} onChange={e => setNote(e.target.value)} />
        </label>
        <p className="text-xs text-gray-500">קישורים ל-[[slug]] נשמרים כטקסט ומומרים לקישורים בתצוגה. השמירה יוצרת גרסה חדשה.</p>
      </div>
    </div>
  );
}

/** חלון כתיבת קוד: מוסיף בלוק קוד במיקום הסמן, או עורך את הבלוק שבו הסמן נמצא */
function CodeDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const editing = editor.isActive('codeBlock');
  const [code, setCode] = useState(() => {
    if (!editing) return '';
    const { $from } = editor.state.selection;
    return $from.parent.textContent;
  });
  const apply = () => {
    if (!code.trim()) return onClose();
    const c = editor.chain().focus();
    if (editing) c.deleteNode('codeBlock');
    c.insertContent({ type: 'codeBlock', content: [{ type: 'text', text: code.replace(/\s+$/, '') }] }).run();
    onClose();
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-2xl p-6 space-y-3">
        <h2 className="text-lg font-bold">{editing ? 'עריכת בלוק קוד' : 'הוספת בלוק קוד'}</h2>
        <textarea autoFocus dir="ltr" spellCheck={false} rows={14} value={code} onChange={e => setCode(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget, a = t.selectionStart; setCode(code.slice(0, a) + '  ' + code.slice(t.selectionEnd)); requestAnimationFrame(() => t.setSelectionRange(a + 2, a + 2)); }
          }}
          placeholder="כתבו או הדביקו כאן את הקוד…"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400" />
        <div className="flex gap-2">
          <button className={btnPrimary} onClick={apply}>{editing ? 'עדכן' : 'הוסף'}</button>
          <button className={btnGhost} onClick={onClose}>ביטול</button>
        </div>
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
  // הטמעה: שלב 1 בחירת אפיון, שלב 2 בחירת סעיפים (או כל האפיון)
  const editingEmbed = mode === 'embed' && editor.isActive('specEmbed');
  const [chosen, setChosen] = useState<{ slug: string; title: string } | null>(editingEmbed ? { slug: editor.getAttributes('specEmbed').slug, title: editor.getAttributes('specEmbed').title } : null);
  const [heads, setHeads] = useState<{ text: string; level: number }[] | null>(null);
  const [picked, setPicked] = useState<string[]>(editingEmbed ? editor.getAttributes('specEmbed').sections ?? [] : []);
  const [whole, setWhole] = useState(!(editingEmbed && (editor.getAttributes('specEmbed').sections ?? []).length));
  useEffect(() => {
    if (!chosen) return; setHeads(null);
    fetch(`/api/specbook/${chosen.slug}/outline`).then(r => r.json()).then(d => setHeads(d.headings ?? [])).catch(() => setHeads([]));
  }, [chosen]);
  const applyEmbed = () => {
    if (!chosen) return;
    const attrs = { slug: chosen.slug, title: chosen.title, sections: whole ? [] : picked };
    if (editingEmbed) editor.chain().focus().updateAttributes('specEmbed', attrs).run();
    else editor.chain().focus().insertContent({ type: 'specEmbed', attrs }).run();
    onClose();
  };
  const toggleHead = (t: string) => setPicked(p => (p.includes(t) ? p.filter(x => x !== t) : [...p, t]));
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
        <p className="text-xs text-gray-500">{mode === 'embed' ? 'אפשר להטמיע אפיון שלם או סעיפים נבחרים ממנו. התוכן מוצג כאן בתצוגה בלבד; עריכה מתבצעת באפיון המקורי, וכל שינוי בו יופיע גם כאן.' : hasSel ? 'הקישור יחול על הטקסט המסומן.' : 'לא סומן טקסט — ייווצר קישור חדש בנקודת הסמן.'}</p>
        {mode === 'external' ? (
          <>
            <label className="block text-sm">כתובת<input className={inputCls} dir="ltr" value={url} onChange={e => setUrl(e.target.value)} autoFocus onKeyDown={e => e.key === 'Enter' && applyExternal()} /></label>
            {!hasSel && !editor.isActive('link') && <label className="block text-sm">טקסט הקישור (אופציונלי)<input className={inputCls} value={text} onChange={e => setText(e.target.value)} /></label>}
            {err && <p className="text-sm text-red-600">{err}</p>}
            <div className="flex gap-2"><button className={btnPrimary} onClick={applyExternal}>הוסף קישור</button><button className={btnGhost} onClick={onClose}>ביטול</button></div>
          </>
        ) : mode === 'embed' && chosen ? (
          <>
            <div className="text-sm"><b>{chosen.title}</b>{!editingEmbed && <button className="text-blue-600 text-xs mr-2" onClick={() => { setChosen(null); setPicked([]); setWhole(true); }}>החלפת אפיון</button>}</div>
            <label className="flex items-center gap-2 text-sm"><input type="radio" checked={whole} onChange={() => setWhole(true)} /> כל האפיון</label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" checked={!whole} onChange={() => setWhole(false)} /> סעיפים נבחרים בלבד</label>
            {!whole && (
              <ul className="max-h-64 overflow-y-auto border rounded-lg divide-y">
                {heads === null && <li className="p-3 text-sm text-gray-400">טוען סעיפים…</li>}
                {heads?.length === 0 && <li className="p-3 text-sm text-gray-400">באפיון אין כותרות — אי אפשר לבחור סעיפים. הגדירו כותרות באפיון המקורי.</li>}
                {heads?.map((h, i) => (
                  <li key={i}><label className="flex items-center gap-2 py-1.5 px-2 text-sm hover:bg-blue-50 cursor-pointer" style={{ paddingInlineStart: `${0.5 + (h.level - 1) * 1.1}rem` }}>
                    <input type="checkbox" checked={picked.includes(h.text)} onChange={() => toggleHead(h.text)} />{h.text}</label></li>
                ))}
              </ul>
            )}
            {!whole && <p className="text-xs text-gray-500">סעיף כולל את כל תתי-הסעיפים שמתחתיו. ניתן לבחור כמה סעיפים.</p>}
            <div className="flex gap-2"><button className={btnPrimary} disabled={!whole && !picked.length} onClick={applyEmbed}>{editingEmbed ? 'עדכן הטמעה' : 'הטמע'}</button><button className={btnGhost} onClick={onClose}>ביטול</button></div>
          </>
        ) : (
          <>
            <input className={inputCls} placeholder="חיפוש אפיון…" value={q} onChange={e => setQ(e.target.value)} autoFocus />
            <ul className="max-h-64 overflow-y-auto border rounded-lg divide-y">
              {!shown.length && <li className="p-3 text-sm text-gray-400">לא נמצאו אפיונים</li>}
              {shown.map(x => (
                <li key={x.slug}><button className="w-full text-right p-2.5 hover:bg-blue-50 text-sm" onClick={() => (mode === 'embed' ? setChosen({ slug: x.slug, title: x.title }) : applyInternal(x.slug, x.title))}>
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
