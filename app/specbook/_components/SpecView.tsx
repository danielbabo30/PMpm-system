'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ClipboardPlus, Download, FileUp, Pencil, SlidersHorizontal } from 'lucide-react';
import SpecEditor from './SpecEditor';
import { MentionInput, MentionText, activeMentionIds, type UserLite } from './Mentions';
import { AssignDrawer, Badge, SpecSummary, SpecType, STATUS_COLOR, STATUS_LABEL, TYPE_COLOR, TYPE_LABEL, btnGhost, btnPrimary, inputCls } from './shared';

interface Detail extends SpecSummary {
  html: string; viewingVersion: number | null; lastReviewedBy?: string; lastReviewedAt?: string;
  changes: { kind: 'first' | 'upload' | 'edit' | 'review'; version: number | null; date: string; note: string; by: string; sections: string[] | null; headline: string; extra: string }[];
  sourceVersion: number | null; rawHtml?: string;
  questions: Question[];
  related: Record<string, { title: string; type: SpecType }>;
}

interface Reply { _id: string; text: string; mentions: UserLite[]; createdBy: string; createdAt: string }
interface Question { _id: string; text: string; mentions: UserLite[]; replies: Reply[]; quote: string; occurrence?: number; section?: string; createdBy: string; createdAt: string; done: boolean; doneBy?: string; doneAt?: string }

/** טקסט שטוח (רווחים מנורמלים) + מיפוי כל תו לצומת טקסט — בסיס לעיגון שאלות במיקום מדויק */
function flatten(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const map: { n: Text; i: number }[] = []; let flat = '';
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    for (let i = 0; i < n.data.length; i++) {
      if (/\s/.test(n.data[i])) { if (flat === '' || flat.endsWith(' ')) continue; flat += ' '; } else flat += n.data[i];
      map.push({ n, i });
    }
  }
  return { flat, map };
}
const allIndexes = (flat: string, q: string) => { const r: number[] = []; for (let k = flat.indexOf(q); k >= 0; k = flat.indexOf(q, k + 1)) r.push(k); return r; };

/** מיקום הלחיצה: איזה מופע של הציטוט (0,1,2…) ובאיזה סעיף — נשמר עם השאלה */
function locateQuote(root: HTMLElement, quote: string, node: Node | null, offset: number) {
  const q = quote.replace(/\s+/g, ' ').trim();
  let occurrence = 0;
  if (q && node) {
    const { flat, map } = flatten(root);
    let pos = map.findIndex(m => m.n === node && m.i >= offset);
    if (pos < 0) { const first = map.findIndex(m => node.contains?.(m.n) || m.n === node); pos = first < 0 ? 0 : first; }
    const hits = allIndexes(flat, q);
    let best = 0; hits.forEach((h, idx) => { if (Math.abs(h - pos) < Math.abs(hits[best] - pos)) best = idx; });
    occurrence = best;
  }
  let section = '';
  if (node) {
    const heads = Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6')).filter(h => !h.closest('.spec-embed'));
    for (const h of heads) { if (h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING || h.contains(node)) section = (h.textContent ?? '').trim(); }
  }
  return { occurrence, section };
}

/** עוטף את המופע המדויק של הטקסט המצוטט ב-span מסומן (עוגן השאלה). אם המופע לא קיים — המופע הראשון. */
function wrapQuote(root: HTMLElement, quote: string, qid: string, occurrence = 0, done = false) {
  const q = quote.replace(/\s+/g, ' ').trim(); if (!q) return;
  const { flat, map } = flatten(root);
  const hits = allIndexes(flat, q); if (!hits.length) return;
  const at = hits[occurrence] ?? hits[0];
  const segs = new Map<Text, { s: number; e: number }>();
  for (let k = at; k < at + q.length; k++) {
    const { n, i } = map[k]; const c = segs.get(n);
    if (!c) segs.set(n, { s: i, e: i + 1 }); else c.e = i + 1;
  }
  segs.forEach(({ s, e }, n) => {
    const mid = n.splitText(s); mid.splitText(e - s);
    const span = document.createElement('span'); span.className = done ? 'q-anchor q-done' : 'q-anchor'; span.dataset.qid = qid;
    mid.parentNode!.replaceChild(span, mid); span.appendChild(mid);
  });
}

export default function SpecView({ slug }: { slug: string }) {
  const [d, setD] = useState<Detail | null>(null); const [missing, setMissing] = useState(false);
  const [ver, setVer] = useState<number | null>(null);
  const [edit, setEdit] = useState(false); const [editing, setEditing] = useState(false); const [rawHtml, setRawHtml] = useState(''); const [showAz, setShowAz] = useState(false); const [showUp, setShowUp] = useState(false);
  const [all, setAll] = useState<SpecSummary[]>([]); const [tracks, setTracks] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ x: number; y: number; slug: string; data?: { title: string; type: SpecType; status: string } } | null>(null);

  const [loadErr, setLoadErr] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/specbook/${slug}${ver ? `?v=${ver}` : ''}`);
      if (r.status === 404) return setMissing(true);
      if (!r.ok) throw new Error(String(r.status));
      setD(await r.json()); setLoadErr(false);
    } catch { setLoadErr(true); } // תקלת רשת/שרת: מציגים הודעה עם "נסה שוב" במקום מסך שגיאה
  }, [slug, ver]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { fetch('/api/specbook').then(r => r.json()).then(x => { setAll(x.items ?? []); setTracks(x.tracks ?? []); }); }, []);

  // כרטיס תצוגה מקדימה בריחוף על [[slug]]
  const docRef = useRef<HTMLDivElement>(null);
  const hoverRef = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a.spec-ref') as HTMLElement | null;
    if (!a) return setPreview(null);
    const s = a.dataset.slug!; const rc = a.getBoundingClientRect();
    setPreview({ x: rc.left, y: rc.bottom + 6, slug: s });
    fetch(`/api/specbook/refs?slug=${s}`).then(r => r.json()).then(data => setPreview(p => p && p.slug === s ? { ...p, data } : p));
  };

  // ── משתמשים לתיוג + קפיצה לשאלה מהתראה (?q=) ──
  const [users, setUsers] = useState<UserLite[]>([]);
  useEffect(() => { fetch('/api/users').then(r => r.json()).then((u: UserLite[]) => Array.isArray(u) && setUsers(u.map(x => ({ id: x.id, name: x.name })))); }, []);
  const [replyOpen, setReplyOpen] = useState<string | null>(null);
  const qJumped = useRef(false);

  // ── שאלות: עוגנים בטקסט + תפריט קליק ימני ──
  const [menu, setMenu] = useState<{ x: number; y: number; quote: string; occurrence: number; section: string } | null>(null);
  const [askQuote, setAskQuote] = useState<{ quote: string; occurrence: number; section: string } | null>(null);
  useEffect(() => {
    const root = docRef.current; if (!root || !d || editing) return;
    root.innerHTML = d.html; // איפוס ואז סימון עוגנים של שאלות פתוחות
    for (const q of d.questions ?? []) if (q.quote) wrapQuote(root, q.quote, q._id, q.occurrence ?? 0, q.done);
  }, [d?.html, d?.questions, editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!menu) return; const close = () => setMenu(null); window.addEventListener('click', close); window.addEventListener('keydown', close); window.addEventListener('scroll', close, true); return () => { window.removeEventListener('click', close); window.removeEventListener('keydown', close); window.removeEventListener('scroll', close, true); }; }, [menu]);
  const onContext = (e: React.MouseEvent) => {
    if (editing) return;
    e.preventDefault();
    const sel = window.getSelection();
    const hasSel = !!sel && !sel.isCollapsed && !!docRef.current?.contains(sel.anchorNode);
    let quote = hasSel ? sel!.toString() : '';
    let node: Node | null = null; let off = 0;
    if (hasSel) { const r = sel!.getRangeAt(0); node = r.startContainer; off = r.startOffset; }
    else {
      const blk = (e.target as HTMLElement).closest('p,li,h1,h2,h3,h4,td,th');
      quote = blk?.textContent ?? ''; // בלי בחירה: הפסקה שנלחצה
      if (blk) { const w = document.createTreeWalker(blk, NodeFilter.SHOW_TEXT); node = w.nextNode(); }
    }
    const clean = quote.replace(/\s+/g, ' ').trim().slice(0, 200);
    const loc = docRef.current ? locateQuote(docRef.current, clean, node, off) : { occurrence: 0, section: '' };
    setMenu({ x: Math.min(e.clientX, window.innerWidth - 170), y: e.clientY, quote: clean, ...loc });
  };
  const flashCard = (qid: string) => {
    const el = document.getElementById(`q-card-${qid}`); if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('spec-flash'); void el.offsetWidth; el.classList.add('spec-flash');
  };
  const goToAnchor = (qid: string) => {
    let el = docRef.current?.querySelector(`.q-anchor[data-qid="${qid}"]`) as HTMLElement | null;
    if (!el) { // הטקסט המצוטט שונה/נמחק — קופצים לכותרת הסעיף ששמרנו
      const sec = (d?.questions ?? []).find(x => x._id === qid)?.section;
      el = (sec && docHeadings().find(h => (h.textContent ?? '').trim() === sec)) || null;
      if (!el) return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('spec-flash'); void el.offsetWidth; el.classList.add('spec-flash');
  };
  useEffect(() => {
    if (!d || qJumped.current) return;
    const qid = new URLSearchParams(location.search).get('q'); if (!qid) return;
    qJumped.current = true;
    setTimeout(() => { flashCard(qid); goToAnchor(qid); }, 300);
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const delReply = async (qid: string, rid: string) => { if (!confirm('למחוק את התגובה?')) return; await fetch(`/api/specbook/${slug}/questions/${qid}/replies?rid=${rid}`, { method: 'DELETE' }); load(); };
  const setDone = async (qid: string, done: boolean) => { await fetch(`/api/specbook/${slug}/questions/${qid}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ done }) }); load(); };
  const delQuestion = async (qid: string) => { if (!confirm('למחוק את השאלה?')) return; await fetch(`/api/specbook/${slug}/questions/${qid}`, { method: 'DELETE' }); load(); };

  // תוכן עניינים אוטומטי: נבנה מכותרות המסמך (בלי כותרות של אפיונים מוטמעים)
  const [toc, setToc] = useState<{ text: string; level: number }[]>([]);
  const docHeadings = () => Array.from(docRef.current?.querySelectorAll('h1,h2,h3,h4') ?? []).filter(h => !h.closest('.spec-embed')) as HTMLElement[];
  useEffect(() => {
    if (editing) return;
    setToc(docHeadings().map(h => ({ text: (h.textContent ?? '').trim(), level: Number(h.tagName[1]) })).filter(x => x.text));
  }, [d?.html, editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const goToc = (i: number) => {
    const h = docHeadings().filter(x => (x.textContent ?? '').trim())[i]; if (!h) return;
    h.scrollIntoView({ behavior: 'smooth', block: 'start' });
    h.classList.remove('spec-flash'); void h.offsetWidth; h.classList.add('spec-flash');
  };

  // מעבר למיקום השינוי: פותח את הגרסה (אם צריך) וגולל לסעיף ששונה
  const [pending, setPending] = useState<{ v: number; heading: string | null } | null>(null);
  const jump = (v: number, heading: string | null) => {
    setEditing(false);
    if (v !== (d?.viewingVersion ?? d?.currentVersion)) setVer(v === d?.currentVersion ? null : v);
    setPending({ v, heading });
  };
  useEffect(() => {
    if (!pending || !d || d.viewingVersion !== pending.v || editing) return;
    const root = docRef.current; if (!root) return;
    const norm = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '');
    const el = pending.heading
      ? Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6')).find(h => !h.closest('.spec-embed') && norm(h.textContent ?? '') === norm(pending.heading!))
      : null;
    const target = (el ?? root) as HTMLElement;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (el) { el.classList.remove('spec-flash'); void (el as HTMLElement).offsetWidth; el.classList.add('spec-flash'); }
    setPending(null);
  }, [pending, d, editing]);

  const startEditing = async () => {
    const r = await fetch(`/api/specbook/${slug}?raw=1`).then(x => x.json());
    setRawHtml(r.rawHtml ?? ''); setEditing(true);
  };

  // קישור "עריכה באפיון המקורי" מאפיון מטמיע (?edit=1) פותח ישר את העורך
  const autoEdit = useRef(false);
  useEffect(() => {
    if (d && !autoEdit.current && new URLSearchParams(location.search).get('edit') === '1') { autoEdit.current = true; startEditing(); }
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps

  if (missing) return <div className="p-10 text-center text-gray-500">האפיון לא נמצא. <Link className="text-blue-600" href="/specbook">חזרה לאינדקס</Link></div>;
  if (!d) return loadErr
    ? <div className="p-10 text-center text-gray-600">לא הצלחנו להתחבר לשרת. <button className="text-blue-600 underline" onClick={load}>נסה שוב</button></div>
    : <div className="p-10 text-gray-400">טוען…</div>;

  const markReviewed = async () => { await fetch(`/api/specbook/${slug}/review`, { method: 'POST' }); load(); };
  const isOld = isOldPre(d);

  return (
    <div className="max-w-7xl mx-auto p-6">
      {loadErr && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-2 mb-3 text-sm">הרענון מהשרת נכשל. <button className="underline" onClick={load}>נסה שוב</button></div>}
      <Link href="/specbook" className="text-sm text-blue-600">← חזרה לאינדקס</Link>
      <div className="flex items-start justify-between gap-4 mt-2 mb-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <Badge className={TYPE_COLOR[d.type]}>{TYPE_LABEL[d.type]}</Badge>
            <Badge className={STATUS_COLOR[d.status]}>{STATUS_LABEL[d.status]}</Badge>
            <span className="text-xs text-gray-400">גרסה {d.currentVersion}</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{d.title}</h1>
          <div className="font-mono text-xs text-gray-400" dir="ltr">{d.slug}</div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {!editing && !isOldPre(d) && <IconBtn label="עריכת תוכן" onClick={startEditing}><Pencil size={18} /></IconBtn>}
          <IconBtn label={`הורד לעריכה ב-Word${d.sourceVersion && d.sourceVersion !== d.viewingVersion ? ` (מקור: גרסה ${d.sourceVersion}, ללא עריכות שנעשו באתר)` : ''}`} href={`/api/specbook/${slug}/docx${ver ? `?v=${ver}` : ''}`}><Download size={18} /></IconBtn>
          <IconBtn label="העלאת גרסה חדשה (קובץ Word)" onClick={() => setShowUp(true)}><FileUp size={18} /></IconBtn>
          <IconBtn label="עריכת פרטים" onClick={() => setEdit(true)}><SlidersHorizontal size={18} /></IconBtn>
          <IconBtn label="צור משימה ב-Azure DevOps" primary onClick={() => setShowAz(true)}><ClipboardPlus size={18} /></IconBtn>
        </div>
      </div>

      {d.needsSpecReview && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 mb-4 flex items-center gap-3 flex-wrap">
          <span className="text-xl">⚠</span>
          <div className="flex-1 min-w-[240px] text-amber-900 text-sm"><b>דורש בדיקת אפיון.</b> {d.reviewReason}</div>
          <button className={btnPrimary} onClick={markReviewed}>סמן אפיון כעדכני</button>
        </div>
      )}
      {isOld && <div className="bg-gray-100 rounded-lg px-4 py-2 mb-4 text-sm">מוצגת גרסה ישנה ({d.viewingVersion}). <button className="text-blue-600" onClick={() => setVer(null)}>לגרסה הנוכחית</button></div>}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        {/* המסמך — HTML נאמן למקור */}
        <div className="min-w-0 order-2 lg:order-1 space-y-4">
          <div className={`grid gap-4 items-start ${!editing ? 'md:grid-cols-[260px_1fr]' : ''}`}>
            {!editing && (
              <Panel title="תוכן עניינים">
                <nav className="max-h-64 overflow-y-auto -mx-1">
                  {!toc.length && <p className="text-xs text-gray-400 px-1 py-1">אין כותרות במסמך. הוסיפו כותרות בעריכה (תפריט הסגנונות) והתוכן יופיע כאן אוטומטית.</p>}
                  {!!toc.length && (() => { const min = Math.min(...toc.map(t => t.level)); return toc.map((t, i) => (
                    <button key={i} onClick={() => goToc(i)} style={{ paddingRight: `${(t.level - min) * 14 + 4}px` }}
                      className={`block w-full text-right text-sm rounded px-1 py-1 hover:bg-blue-50 hover:text-blue-700 ${t.level === min ? 'font-medium text-gray-800' : 'text-gray-600'}`}>{t.text}</button>
                  )); })()}
                </nav>
              </Panel>
            )}
            <ChangeTable rows={d.changes} current={d.currentVersion} viewing={d.viewingVersion} onJump={jump} />
          </div>
          {editing ? (
            <SpecEditor slug={slug} initialHtml={rawHtml} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); setVer(null); load(); }} />
          ) : (
            <article className="bg-white border rounded-xl p-8 min-w-0" onContextMenu={onContext} onClick={e => { const a = (e.target as HTMLElement).closest('.q-anchor') as HTMLElement | null; if (a) flashCard(a.dataset.qid!); }}>
              <div ref={docRef} className="spec-doc" dir="rtl" onMouseOver={hoverRef} onMouseLeave={() => setPreview(null)} dangerouslySetInnerHTML={{ __html: d.html }} />
            </article>
          )}
        </div>

        <aside className="space-y-4 order-1 lg:order-2">
          <div id="spec-save-slot" />
          <Panel title="פרטים">
            <Row k={d.extraTracks?.length ? 'אפיקים' : 'אפיק'} v={[d.track, ...(d.extraTracks ?? [])].filter(Boolean).join(' · ') || '—'} /><Row k="אחראי" v={d.owner || '—'} />
            <Row k="עודכן" v={new Date(d.updatedAt).toLocaleDateString('he-IL')} />
            {d.lastReviewedBy && <Row k="נבדק לאחרונה" v={`${d.lastReviewedBy}, ${new Date(d.lastReviewedAt!).toLocaleDateString('he-IL')}`} />}
          </Panel>
          <Panel title={`משימות ב-Azure (${d.azureWorkItems.length})`}>
            {!d.azureWorkItems.length ? <p className="text-xs text-gray-400">אין משימות מקושרות</p> : d.azureWorkItems.map(w => (
              <a key={w.id} href={w.url} target="_blank" rel="noreferrer" className="block text-sm hover:bg-gray-50 rounded p-1">
                <span className="text-blue-600">#{w.id}</span> {w.title} {w.state && <Badge className="bg-gray-100 text-gray-600">{w.state}</Badge>}
              </a>
            ))}
            {d.azureWorkItems.length > 0 && <button className="text-xs text-blue-600" onClick={() => fetch(`/api/specbook/${slug}/azure?refresh=1`).then(load)}>רענן סטטוסים</button>}
          </Panel>
          <Panel title={`שאלות (${(d.questions ?? []).filter(q => !q.done).length} פתוחות)`}>
            {!(d.questions ?? []).length ? <p className="text-xs text-gray-400">אין שאלות. סמנו טקסט ולחצו קליק ימני → "הוסף שאלה".</p> : (
              <ul className="space-y-2">
                {[...(d.questions ?? [])].sort((x, y) => Number(x.done) - Number(y.done) || +new Date(x.createdAt) - +new Date(y.createdAt)).map(q => (
                  <li key={q._id} id={`q-card-${q._id}`} onClick={e => { if (!(e.target as HTMLElement).closest('button,a,input,textarea,select')) goToAnchor(q._id); }} title="לחיצה — מעבר למיקום השאלה במסמך" className={`border rounded-lg p-2.5 text-sm transition-colors cursor-pointer ${q.done ? 'bg-gray-50 border-gray-200' : 'bg-amber-50/40 border-amber-200'}`}>
                    {q.quote && <button onClick={() => goToAnchor(q._id)} className="block w-full text-right text-xs text-gray-500 border-r-2 border-amber-300 pr-2 mb-1.5 truncate hover:text-blue-600" title="מעבר למיקום בטקסט">{q.quote}</button>}
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <div className={`whitespace-pre-line break-words ${q.done ? 'line-through text-gray-400' : 'text-gray-800'}`}><MentionText text={q.text} mentions={q.mentions ?? []} /></div>
                        <div className="text-[11px] text-gray-400 mt-1">{q.createdBy} · {new Date(q.createdAt).toLocaleDateString('he-IL')}{q.done && q.doneBy ? ` · הושלם ע"י ${q.doneBy}` : ''}</div>
                      </div>
                      <button onClick={() => delQuestion(q._id)} className="text-gray-300 hover:text-red-600 text-xs" title="מחק שאלה">✕</button>
                    </div>
                    {(q.replies ?? []).length > 0 && (
                      <ul className="mt-2 mr-1 pr-2 border-r-2 border-gray-200 space-y-1.5">
                        {q.replies.map(r => (
                          <li key={r._id} className="text-sm group">
                            <div className="whitespace-pre-line break-words text-gray-700"><MentionText text={r.text} mentions={r.mentions ?? []} /></div>
                            <div className="text-[11px] text-gray-400">{r.createdBy} · {new Date(r.createdAt).toLocaleDateString('he-IL')}
                              <button onClick={() => delReply(q._id, r._id)} className="mr-2 text-gray-300 hover:text-red-600 opacity-0 group-hover:opacity-100" title="מחק תגובה">✕</button></div>
                          </li>
                        ))}
                      </ul>
                    )}
                    {replyOpen === q._id
                      ? <ReplyBox slug={slug} qid={q._id} users={users} onClose={() => setReplyOpen(null)} onDone={() => { setReplyOpen(null); load(); }} />
                      : <button onClick={() => setReplyOpen(q._id)} className="text-xs text-blue-600 mt-2 block">↩ הגב</button>}
                    <label className="flex items-center gap-1.5 mt-2 text-xs text-gray-600 cursor-pointer w-fit">
                      <input type="checkbox" checked={q.done} onChange={e => setDone(q._id, e.target.checked)} /> הושלם
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>

      {preview && (
        <div className="fixed z-50 bg-white border shadow-lg rounded-lg p-3 text-sm w-64 pointer-events-none" style={{ top: preview.y, left: Math.min(preview.x, window.innerWidth - 270) }} dir="rtl">
          {preview.data ? (<>
            <div className="font-medium">{preview.data.title}</div>
            <div className="flex gap-1 mt-1"><Badge className={TYPE_COLOR[preview.data.type]}>{TYPE_LABEL[preview.data.type]}</Badge><Badge className={STATUS_COLOR[preview.data.status]}>{STATUS_LABEL[preview.data.status]}</Badge></div>
          </>) : <span className="text-gray-400">טוען…</span>}
        </div>
      )}

      {menu && (
        <div className="fixed z-[70] bg-white border rounded-lg shadow-lg py-1 text-sm w-40" style={{ top: menu.y, left: menu.x }} dir="rtl" onClick={e => e.stopPropagation()}>
          <button className="w-full text-right px-3 py-2 hover:bg-blue-50" onClick={() => { setAskQuote({ quote: menu.quote, occurrence: menu.occurrence, section: menu.section }); setMenu(null); }}>💬 הוסף שאלה</button>
        </div>
      )}
      {askQuote !== null && <QuestionModal slug={slug} users={users} quote={askQuote.quote} occurrence={askQuote.occurrence} section={askQuote.section} onClose={() => setAskQuote(null)} onDone={() => { setAskQuote(null); load(); }} />}
      {edit && <AssignDrawer slug={slug} all={all} tracks={tracks} onClose={() => setEdit(false)} onSaved={s => { setEdit(false); if (s !== slug) location.href = `/specbook/${s}`; else load(); }} />}
      {showUp && <UploadVersion slug={slug} onClose={() => setShowUp(false)} onDone={() => { setShowUp(false); setVer(null); load(); }} />}
      {showAz && <AzureModal slug={slug} title={d.title} onClose={() => setShowAz(false)} onDone={() => { setShowAz(false); load(); }} />}
    </div>
  );
}

const Panel = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="bg-white border rounded-xl p-4 space-y-1.5"><h3 className="text-sm font-semibold text-gray-700 mb-1">{title}</h3>{children}</section>
);
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between text-sm"><span className="text-gray-500">{k}</span><span>{v}</span></div>;
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" dir="rtl">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-3"><h2 className="text-lg font-bold">{title}</h2>{children}</div>
    </div>
  );
}

function UploadVersion({ slug, onClose, onDone }: { slug: string; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = async () => {
    if (!file) return; setBusy(true); setErr('');
    const fd = new FormData(); fd.append('file', file); fd.append('note', note);
    const r = await fetch(`/api/specbook/${slug}/versions`, { method: 'POST', body: fd });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? 'שגיאה'); onDone();
  };
  return (
    <Modal title="העלאת גרסה חדשה" onClose={onClose}>
      <input type="file" accept=".docx" onChange={e => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
      <p className="text-xs text-gray-500">השינויים ביחס לגרסה הקודמת יזוהו ויירשמו אוטומטית.</p>
      <label className="block text-sm">הערה נוספת (אופציונלי)<textarea className={inputCls} rows={3} value={note} onChange={e => setNote(e.target.value)} /></label>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2"><button className={btnPrimary} disabled={!file || busy} onClick={go}>{busy ? 'מעלה…' : 'העלה'}</button><button className={btnGhost} onClick={onClose}>ביטול</button></div>
    </Modal>
  );
}

function AzureModal({ slug, title, onClose, onDone }: { slug: string; title: string; onClose: () => void; onDone: () => void }) {
  const [types, setTypes] = useState<string[]>([]); const [configured, setConfigured] = useState(true);
  const [f, setF] = useState({ title: '', type: '', description: '' }); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { fetch(`/api/specbook/${slug}/azure`).then(r => r.json()).then(x => { setTypes(x.types); setConfigured(x.configured); setF(p => ({ ...p, type: x.types[0] })); }); }, [slug]);
  const go = async () => {
    setBusy(true); setErr('');
    const r = await fetch(`/api/specbook/${slug}/azure`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) return setErr(d.error ?? 'שגיאה'); onDone();
  };
  return (
    <Modal title="צור משימה ב-Azure DevOps" onClose={onClose}>
      <p className="text-xs text-gray-500">המשימה תכלול קישור חזרה לאפיון "{title}".</p>
      {!configured && <p className="text-sm text-red-600">חסר AZURE_DEVOPS_PAT בהגדרות השרת.</p>}
      <label className="block text-sm">כותרת<input className={inputCls} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <label className="block text-sm">סוג<select className={inputCls} value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{types.map(t => <option key={t}>{t}</option>)}</select></label>
      <label className="block text-sm">תיאור<textarea className={inputCls} rows={4} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2"><button className={btnPrimary} disabled={!f.title.trim() || busy || !configured} onClick={go}>{busy ? 'יוצר…' : 'צור משימה'}</button><button className={btnGhost} onClick={onClose}>ביטול</button></div>
    </Modal>
  );
}

const isOldPre = (d: { viewingVersion: number | null; currentVersion: number }) => d.viewingVersion !== null && d.viewingVersion !== d.currentVersion;

const KIND_LABEL: Record<string, string> = { first: 'העלאה ראשונית', upload: 'קובץ Word חדש', edit: 'עריכה באתר', review: 'בדיקת אפיון' };
const fmtDate = (s: string) => new Date(s).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** טבלת שינויים — מוצגת לפני תוכן האפיון. מציגה רק את הסעיפים ששונו; לחיצה מובילה למיקום השינוי. */
function ChangeTable({ rows, current, viewing, onJump }: { rows: Detail['changes']; current: number; viewing: number | null; onJump: (v: number, heading: string | null) => void }) {
  return (
    <section className="bg-white border rounded-xl overflow-hidden">
      <h2 className="text-sm font-semibold text-gray-700 px-4 py-2.5 bg-gray-50 border-b">טבלת שינויים</h2>
      <div className="overflow-x-auto max-h-64 overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-gray-500 bg-white sticky top-0"><tr>
            <th className="text-right font-medium px-4 py-2 w-16">גרסה</th><th className="text-right font-medium px-4 py-2 w-32">תאריך שינוי</th>
            <th className="text-right font-medium px-4 py-2">סעיפים ששונו</th><th className="text-right font-medium px-4 py-2 w-32">בוצע ע"י</th>
          </tr></thead>
          <tbody className="divide-y">
            {rows.map((r, i) => {
              const first = r.sections?.[0];
              return (
                <tr key={i} className={r.version === (viewing ?? current) ? 'bg-blue-50/50' : ''}>
                  <td className="px-4 py-2 align-top whitespace-nowrap tabular-nums">{r.version != null
                    ? <button className="text-blue-600 font-medium hover:underline" title={r.version === current ? 'הגרסה הנוכחית — מעבר למיקום השינוי' : 'מעבר למיקום השינוי'} onClick={() => onJump(r.version!, first ?? null)}>{r.version}</button>
                    : <span className="text-gray-300">—</span>}</td>
                  <td className="px-4 py-2 align-top whitespace-nowrap text-gray-600">{fmtDate(r.date)}</td>
                  <td className="px-4 py-2 align-top">
                    {r.sections && r.sections.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {r.sections.map(s => (
                          <button key={s} onClick={() => onJump(r.version!, s || null)} className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-full px-2.5 py-0.5 text-xs">
                            {s || 'תחילת המסמך'}
                          </button>
                        ))}
                      </div>
                    ) : r.sections ? <span className="text-gray-400">{r.kind === 'first' ? 'העלאה ראשונית' : 'לא זוהו שינויי תוכן'}</span>
                      : <span className="whitespace-pre-line text-gray-600">{r.kind === 'review' ? r.note : (r.note.split('\n')[0] || KIND_LABEL[r.kind])}</span>}
                    {r.headline && <div className="text-xs text-gray-400 mt-1">{r.headline}</div>}
                    {r.extra && <div className="text-xs text-gray-500 mt-1">הערה: {r.extra}</div>}
                  </td>
                  <td className="px-4 py-2 align-top text-gray-600">{r.by}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** כפתור אייקון עם הסבר בריחוף (title) ותווית נגישות */
function IconBtn({ label, onClick, href, primary, children }: { label: string; onClick?: () => void; href?: string; primary?: boolean; children: React.ReactNode }) {
  const cls = `inline-flex items-center justify-center w-10 h-10 rounded-lg border transition-colors ${primary ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700' : 'border-gray-300 text-gray-700 bg-white hover:bg-gray-50'}`;
  return href
    ? <a className={cls} href={href} title={label} aria-label={label}>{children}</a>
    : <button type="button" className={cls} onClick={onClick} title={label} aria-label={label}>{children}</button>;
}

function QuestionModal({ slug, quote, occurrence, section, users, onClose, onDone }: { slug: string; quote: string; occurrence: number; section: string; users: UserLite[]; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(''); const [mentions, setMentions] = useState<UserLite[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    const r = await fetch(`/api/specbook/${slug}/questions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, quote, occurrence, section, mentions: activeMentionIds(text, mentions) }) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? 'שגיאה'); onDone();
  };
  return (
    <Modal title="הוספת שאלה" onClose={onClose}>
      {quote && <p className="text-xs text-gray-500 border-r-2 border-amber-300 pr-2 line-clamp-3">{quote}</p>}
      <MentionInput value={text} onChange={setText} mentions={mentions} onMentions={setMentions} users={users} rows={4} autoFocus placeholder="מה השאלה?" />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2"><button className={btnPrimary} disabled={!text.trim() || busy} onClick={go}>{busy ? 'שומר…' : 'הוסף שאלה'}</button><button className={btnGhost} onClick={onClose}>ביטול</button></div>
    </Modal>
  );
}

function ReplyBox({ slug, qid, users, onClose, onDone }: { slug: string; qid: string; users: UserLite[]; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(''); const [mentions, setMentions] = useState<UserLite[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    const r = await fetch(`/api/specbook/${slug}/questions/${qid}/replies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, mentions: activeMentionIds(text, mentions) }) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? 'שגיאה'); onDone();
  };
  return (
    <div className="mt-2 space-y-1.5">
      <MentionInput value={text} onChange={setText} mentions={mentions} onMentions={setMentions} users={users} rows={2} autoFocus placeholder="כתבו תגובה…" />
      {err && <p className="text-xs text-red-600">{err}</p>}
      <div className="flex gap-2"><button className={btnPrimary + ' !py-1 !px-3'} disabled={!text.trim() || busy} onClick={go}>שלח</button><button className={btnGhost + ' !py-1 !px-3'} onClick={onClose}>ביטול</button></div>
    </div>
  );
}
