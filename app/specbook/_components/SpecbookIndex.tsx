'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FilePlus2, FileUp, Tags } from 'lucide-react';
import { AssignDrawer, TracksModal, Badge, SpecSummary, SpecType, STATUS_COLOR, STATUS_LABEL, TYPE_COLOR, TYPE_LABEL, btnGhost, btnPrimary, inputCls } from './shared';

interface InboxItem { workItemId: number; title: string; state: string; type: string; url: string }
const NO_TRACK = '__none';
function IconBtn({ label, onClick, primary, disabled, children }: { label: string; onClick: () => void; primary?: boolean; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center w-10 h-10 rounded-lg border transition-colors disabled:opacity-50 ${primary ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700' : 'border-gray-300 text-gray-700 bg-white hover:bg-gray-50'}`}>{children}</button>
  );
}

export default function SpecbookIndex() {
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState(''); const [status, setStatus] = useState('');
  const [items, setItems] = useState<SpecSummary[]>([]); const [all, setAll] = useState<SpecSummary[]>([]);
  const [tracks, setTracks] = useState<string[]>([]); const [type, setType] = useState('');
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false); const [drag, setDrag] = useState(false);
  const [uploadErr, setUploadErr] = useState('');
  const [assign, setAssign] = useState<string | null>(null); const [showTracks, setShowTracks] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [newOpen, setNewOpen] = useState(false); const [newTitle, setNewTitle] = useState(''); const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (type) p.set('type', type);
    if (status) p.set('status', status);
    const [list, full, ib] = await Promise.all([
      fetch(`/api/specbook?${p}`).then(r => r.json()),
      fetch('/api/specbook').then(r => r.json()),
      fetch('/api/specbook/inbox').then(r => r.json()),
    ]);
    setItems(list.items ?? []); setAll(full.items ?? []); setTracks(full.tracks ?? []); setInbox(ib.items ?? []);
    setLoading(false);
  }, [q, type, status]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true); setUploadErr('');
    const fd = new FormData(); fd.append('file', file);
    const r = await fetch('/api/specbook/upload', { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    setUploading(false);
    if (!r.ok) return setUploadErr(d.error ?? 'שגיאה בהעלאה');
    await load(); setAssign(d.slug); // נפתחת מגירת השיוך
  };

  // מסמך חדש: כתיבה ישירות באתר (בלי Word) — עוברים ישר לעורך
  const createDoc = async () => {
    if (!newTitle.trim()) return;
    setCreating(true); setUploadErr('');
    const r = await fetch('/api/specbook/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: newTitle }) });
    const d = await r.json().catch(() => ({}));
    setCreating(false);
    if (!r.ok) return setUploadErr(d.error ?? 'שגיאה ביצירת המסמך');
    location.href = `/specbook/${d.slug}?edit=1`;
  };

  const flagged = all.filter(e => e.needsSpecReview);
  // הטאבים הם האפיקים (מהרשימה המנוהלת) + "ללא אפיק" אם יש כאלה
  const hasNoTrack = all.some(e => !e.track);
  const tabs = [{ key: 'all', label: 'הכל' }, ...tracks.map(t => ({ key: `t:${t}`, label: t })), ...(hasNoTrack ? [{ key: NO_TRACK, label: 'ללא אפיק' }] : []), { key: 'alerts', label: 'התראות' }];
  const inTrackTab = tab.startsWith('t:') || tab === NO_TRACK;
  const visible = tab === 'all' || tab === 'alerts' ? items : items.filter(e => (tab === NO_TRACK ? !e.track : e.track === tab.slice(2) || e.extraTracks?.includes(tab.slice(2))));
  // בכל האפיקים: קיבוץ לפי אפיק; בתוך אפיק: קיבוץ לפי סוג
  const byTrack = visible.reduce<Record<string, SpecSummary[]>>((m, e) => { (m[inTrackTab ? TYPE_LABEL[e.type as SpecType] : e.track || 'ללא אפיק'] ||= []).push(e); return m; }, {});

  const inboxAct = async (workItemId: number, action: string, slug?: string) => {
    await fetch('/api/specbook/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workItemId, action, slug }) });
    load();
  };

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">ספר אפיון חי</h1>
          <p className="text-sm text-gray-500">מקרא ואינדקס המערכת — {all.length} ישויות</p>
        </div>
        <div className="flex items-center gap-2">
          <IconBtn label="ניהול אפיקים" onClick={() => setShowTracks(true)}><Tags size={18} /></IconBtn>
          <IconBtn label="מסמך חדש (כתיבה באתר)" onClick={() => setNewOpen(o => !o)}><FilePlus2 size={18} /></IconBtn>
          <IconBtn label={uploading ? 'מעלה ומעבד…' : 'העלאת אפיון (Word)'} primary disabled={uploading} onClick={() => fileRef.current?.click()}><FileUp size={18} /></IconBtn>
        </div>
        <input ref={fileRef} type="file" accept=".docx" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
      </div>

      {newOpen && (
        <div className="flex items-center gap-2 bg-white border rounded-xl p-3">
          <input className={inputCls} placeholder="שם המסמך החדש…" value={newTitle} autoFocus onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key === 'Enter' && createDoc()} />
          <button className={btnPrimary} disabled={creating || !newTitle.trim()} onClick={createDoc}>{creating ? 'יוצר…' : 'צור ופתח לעריכה'}</button>
          <button className={btnGhost} onClick={() => setNewOpen(false)}>ביטול</button>
        </div>
      )}

      {/* אזור גרירה */}
      <div
        onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files?.[0]); }}
        className={`border-2 border-dashed rounded-xl p-4 text-center text-sm transition-colors ${drag ? 'border-blue-400 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-400'}`}
      >גררו לכאן קובץ .docx כדי ליצור אפיון חדש (או לחצו "מסמך חדש" לכתיבה ישירות באתר)</div>
      {uploadErr && <p className="text-sm text-red-600">{uploadErr}</p>}

      {flagged.length > 0 && tab !== 'alerts' && (
        <button onClick={() => setTab('alerts')} className="w-full text-right bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-4 py-2 text-sm">
          ⚠ {flagged.length} אפיונים דורשים בדיקה בעקבות משימות חדשות ב-Azure DevOps — לחצו לצפייה
        </button>
      )}

      <div className="flex flex-wrap items-center gap-x-1 border-b">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${tab === t.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {t.label}{t.key === 'alerts' && (flagged.length + inbox.length > 0) && <span className="mr-1.5 bg-red-500 text-white rounded-full text-[11px] px-1.5">{flagged.length + inbox.length}</span>}
          </button>
        ))}
      </div>

      {tab !== 'alerts' && (
        <>
          <div className="flex flex-wrap gap-2">
            <input className={inputCls + ' max-w-xs'} placeholder="חיפוש: כותרת, slug או תוכן…" value={q} onChange={e => setQ(e.target.value)} />
            <select className={inputCls + ' max-w-[160px]'} value={type} onChange={e => setType(e.target.value)}>
              <option value="">כל הסוגים</option>{Object.entries(TYPE_LABEL).filter(([k]) => k !== 'glossary').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className={inputCls + ' max-w-[160px]'} value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">כל הסטטוסים</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {loading ? <p className="text-gray-400 text-sm">טוען…</p> : !visible.length ? (
            <p className="text-gray-400 text-sm py-10 text-center">{all.length ? 'לא נמצאו תוצאות' : 'עדיין אין אפיונים. העלו קובץ Word ראשון.'}</p>
          ) : Object.entries(byTrack).map(([mod, list]) => (
            <section key={mod}>
              <h2 className="text-sm font-semibold text-gray-500 mb-2">{mod} <span className="text-gray-300">({list.length})</span></h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {list.map(e => <Card key={e.slug} e={e} />)}
              </div>
            </section>
          ))}
        </>
      )}

      {tab === 'alerts' && (
        <div className="space-y-6">
          <section>
            <h2 className="font-semibold mb-2">משימות ממתינות לבדיקת אפיון ({flagged.length})</h2>
            {!flagged.length ? <p className="text-sm text-gray-400">אין אפיונים שממתינים לבדיקה 🎉</p> : (
              <div className="grid gap-2 sm:grid-cols-2">{flagged.map(e => <Card key={e.slug} e={e} />)}</div>
            )}
          </section>
          <section>
            <h2 className="font-semibold mb-2">תור משימות ללא אפיון ({inbox.length})</h2>
            {!inbox.length ? <p className="text-sm text-gray-400">התור ריק</p> : (
              <ul className="space-y-2">
                {inbox.map(i => (
                  <li key={i.workItemId} className="bg-white border rounded-lg p-3 flex items-center gap-3 flex-wrap">
                    <div className="flex-1 min-w-[220px] text-sm">
                      נפתחה משימה <a href={i.url} target="_blank" rel="noreferrer" className="text-blue-600 font-medium">#{i.workItemId}</a> — {i.title}
                      <span className="text-gray-400"> · האם נדרש ליצור/לעדכן אפיון?</span>
                    </div>
                    <select className="border rounded-lg px-2 py-1 text-sm" defaultValue="" onChange={e => e.target.value && inboxAct(i.workItemId, 'assign', e.target.value)}>
                      <option value="">שייך לאפיון…</option>{all.map(e => <option key={e.slug} value={e.slug}>{e.title}</option>)}
                    </select>
                    <button className={btnGhost} onClick={() => inboxAct(i.workItemId, 'dismiss')}>לא נדרש אפיון</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {showTracks && <TracksModal onClose={() => { setShowTracks(false); load(); }} onChanged={setTracks} />}
      {assign && <AssignDrawer isNew slug={assign} all={all} tracks={tracks} onClose={() => setAssign(null)} onSaved={s => { setAssign(null); location.href = `/specbook/${s}`; }} />}
    </div>
  );
}

function Card({ e }: { e: SpecSummary }) {
  return (
    <Link href={`/specbook/${e.slug}`} className="block bg-white border rounded-xl p-3 hover:border-blue-300 hover:shadow-sm transition">
      <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
        <Badge className={TYPE_COLOR[e.type as SpecType]}>{TYPE_LABEL[e.type as SpecType]}</Badge>
        <Badge className={STATUS_COLOR[e.status]}>{STATUS_LABEL[e.status]}</Badge>
        {e.type === 'feature' && !e.track && <Badge className="bg-red-100 text-red-700">חסר אפיק</Badge>}
        {e.needsSpecReview && <Badge className="bg-amber-100 text-amber-800">דורש בדיקת אפיון</Badge>}
      </div>
      <div className="font-medium text-gray-900 text-sm leading-snug">{e.title}</div>
      {e.track && <div className="text-xs text-gray-500 mt-1">אפיק: {[e.track, ...(e.extraTracks ?? [])].join(' · ')}</div>}
      <div className="font-mono text-xs text-gray-400 mt-1" dir="ltr">{e.slug}</div>
      {(e.usedBy.length > 0 || e.dependsOn.length > 0) && (
        <div className="text-xs text-gray-500 mt-2">קשור ל-{e.dependsOn.length} · בשימוש ע"י {e.usedBy.length}</div>
      )}
    </Link>
  );
}
