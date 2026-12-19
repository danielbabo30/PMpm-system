'use client';
import { useEffect, useState } from 'react';

export type SpecType = 'feature' | 'job' | 'api' | 'glossary';
export interface SpecSummary {
  slug: string; title: string; type: SpecType; track: string; extraTracks: string[]; status: string; owner: string;
  dependsOn: string[]; usedBy: string[]; needsSpecReview: boolean; reviewReason?: string;
  azureWorkItems: { id: number; title: string; state: string; url: string }[]; currentVersion: number; updatedAt: string;
}

export const TYPE_LABEL: Record<SpecType, string> = { feature: 'פיצ\'ר', job: 'ג\'וב', api: 'API', glossary: 'מונח' };
export const TYPE_COLOR: Record<SpecType, string> = {
  feature: 'bg-blue-50 text-blue-700', job: 'bg-purple-50 text-purple-700', api: 'bg-emerald-50 text-emerald-700', glossary: 'bg-amber-50 text-amber-700',
};
export const STATUS_LABEL: Record<string, string> = { draft: 'טיוטה', in_review: 'בבדיקה', in_dev: 'בפיתוח', prod: 'בייצור', deprecated: 'מבוטל' };
export const STATUS_COLOR: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600', in_review: 'bg-yellow-50 text-yellow-700', in_dev: 'bg-sky-50 text-sky-700',
  prod: 'bg-green-50 text-green-700', deprecated: 'bg-red-50 text-red-600',
};

export function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${className}`}>{children}</span>;
}

export const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400';
export const btnPrimary = 'px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50';
export const btnGhost = 'px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50';

/** מגירת שיוך/עריכת מטא-דאטה — נפתחת אחרי העלאה וגם מכפתור "עריכת פרטים" */
export function AssignDrawer({ slug, all, tracks, onClose, onSaved, isNew }: {
  slug: string; all: SpecSummary[]; tracks: string[]; onClose: () => void; onSaved: (slug: string) => void; isNew?: boolean;
}) {
  const cur = all.find(e => e.slug === slug);
  const [f, setF] = useState({
    title: cur?.title ?? '', newSlug: slug, type: cur?.type ?? 'feature', tracks: [cur?.track, ...(cur?.extraTracks ?? [])].filter(Boolean) as string[], status: cur?.status ?? 'draft',
    owner: cur?.owner ?? '', dependsOn: cur?.dependsOn ?? [] as string[],
  });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [dep, setDep] = useState('');
  const [trackList, setTrackList] = useState<string[]>(tracks); const [showTracks, setShowTracks] = useState(false);
  const set = (k: string, v: unknown) => setF(p => ({ ...p, [k]: v }));

  const save = async () => {
    if (f.type === 'feature' && !f.tracks.length) return setErr('פיצ\'ר חייב להיות משויך לאפיק');
    setBusy(true); setErr('');
    const r = await fetch(`/api/specbook/${slug}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, track: f.tracks[0] ?? '', extraTracks: f.tracks.slice(1) }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error ?? 'שגיאה בשמירה');
    onSaved(d.slug);
  };

  return (
    <div className="fixed inset-0 z-50 flex" dir="rtl">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside className="relative mr-0 ml-auto w-full max-w-md bg-white h-full shadow-xl overflow-y-auto p-6 space-y-4">
        <h2 className="text-lg font-bold">{isNew ? 'שיוך האפיון שהועלה' : 'עריכת פרטי אפיון'}</h2>
        <label className="block text-sm">כותרת<input className={inputCls} value={f.title} onChange={e => set('title', e.target.value)} /></label>
        <label className="block text-sm">Slug (מזהה ייחודי, באנגלית)
          <input className={inputCls + ' font-mono'} dir="ltr" value={f.newSlug} onChange={e => set('newSlug', e.target.value.toLowerCase())} placeholder="job-send-invoice" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">סוג
            <select className={inputCls} value={f.type} onChange={e => set('type', e.target.value)}>
              {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          <label className="block text-sm">סטטוס
            <select className={inputCls} value={f.status} onChange={e => set('status', e.target.value)}>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
        </div>
        <div className="text-sm">
          <div className="mb-1">אפיקים{f.type === 'feature' && <span className="text-red-500"> *</span>}</div>
          <TrackMultiSelect options={trackList} value={f.tracks} onChange={v => set('tracks', v)} onManage={() => setShowTracks(true)} />
        </div>
        {showTracks && <TracksModal onClose={() => setShowTracks(false)} onChanged={names => setTrackList(names)} />}
        <label className="block text-sm">אחראי<input className={inputCls} value={f.owner} onChange={e => set('owner', e.target.value)} /></label>
        <div className="text-sm">
          קשור ל
          <div className="flex flex-wrap gap-1.5 my-2">
            {f.dependsOn.map(s => (
              <span key={s} className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 rounded-full px-2 py-0.5 text-xs font-mono" dir="ltr">
                {s}<button type="button" onClick={() => set('dependsOn', f.dependsOn.filter(x => x !== s))} className="hover:text-red-600">×</button>
              </span>
            ))}
            {!f.dependsOn.length && <span className="text-gray-400 text-xs">אין. קישורי [[slug]] במסמך מתווספים אוטומטית.</span>}
          </div>
          <div className="flex gap-2">
            <input className={inputCls + ' font-mono'} dir="ltr" list="sb-all" value={dep} onChange={e => setDep(e.target.value)} placeholder="slug להוספה" />
            <datalist id="sb-all">{all.filter(e => e.slug !== slug).map(e => <option key={e.slug} value={e.slug}>{e.title}</option>)}</datalist>
            <button type="button" className={btnGhost} onClick={() => { const s = dep.trim().toLowerCase(); if (s && !f.dependsOn.includes(s)) set('dependsOn', [...f.dependsOn, s]); setDep(''); }}>הוסף</button>
          </div>
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2 pt-2">
          <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? 'שומר…' : 'שמור'}</button>
          <button className={btnGhost} onClick={onClose}>{isNew ? 'אחר כך' : 'ביטול'}</button>
        </div>
      </aside>
    </div>
  );
}

/** ניהול אפיקים: הקמה, שינוי שם, ומחיקה (רק לאפיק ריק) */
export function TracksModal({ onClose, onChanged }: { onClose: () => void; onChanged: (names: string[]) => void }) {
  const [items, setItems] = useState<{ id: string; name: string; count: number }[]>([]);
  const [name, setName] = useState(''); const [err, setErr] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const load = async () => {
    const d = await fetch('/api/specbook/tracks').then(r => r.json());
    setItems(d.items ?? []); onChanged((d.items ?? []).map((t: { name: string }) => t.name));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const call = async (url: string, method: string, body?: unknown) => {
    setErr('');
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) { setErr((await r.json().catch(() => ({}))).error ?? 'שגיאה'); return false; }
    await load(); return true;
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-3 max-h-[85vh] overflow-y-auto">
        <h2 className="text-lg font-bold">ניהול אפיקים</h2>
        <form className="flex gap-2" onSubmit={async e => { e.preventDefault(); if (await call('/api/specbook/tracks', 'POST', { name })) setName(''); }}>
          <input className={inputCls} placeholder="שם אפיק חדש" value={name} onChange={e => setName(e.target.value)} />
          <button className={btnPrimary + ' whitespace-nowrap'} disabled={!name.trim()}>+ הקם אפיק</button>
        </form>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <ul className="divide-y border rounded-lg">
          {!items.length && <li className="p-3 text-sm text-gray-400">עדיין אין אפיקים. הקימו את הראשון למעלה.</li>}
          {items.map(t => (
            <li key={t.id} className="p-2.5 flex items-center gap-2 text-sm">
              {editing?.id === t.id ? (
                <>
                  <input className={inputCls} value={editing.name} onChange={e => setEditing({ id: t.id, name: e.target.value })} autoFocus />
                  <button className="text-blue-600" onClick={async () => { if (await call(`/api/specbook/tracks/${t.id}`, 'PATCH', { name: editing.name })) setEditing(null); }}>שמור</button>
                  <button className="text-gray-500" onClick={() => setEditing(null)}>ביטול</button>
                </>
              ) : (
                <>
                  <span className="flex-1">{t.name} <span className="text-xs text-gray-400">({t.count} ישויות)</span></span>
                  <button className="text-blue-600" onClick={() => setEditing({ id: t.id, name: t.name })}>שנה שם</button>
                  <button className="text-red-600 disabled:text-gray-300" disabled={t.count > 0} title={t.count > 0 ? 'לא ניתן למחוק אפיק שיש בו ישויות' : ''}
                    onClick={() => confirm(`למחוק את האפיק "${t.name}"?`) && call(`/api/specbook/tracks/${t.id}`, 'DELETE')}>מחק</button>
                </>
              )}
            </li>
          ))}
        </ul>
        <button className={btnGhost} onClick={onClose}>סגור</button>
      </div>
    </div>
  );
}

/** שדה אחד עם בחירה מרובה: האפיק הראשון שנבחר הוא הראשי (קיבוץ ב"הכל"), השאר נוספים */
function TrackMultiSelect({ options, value, onChange, onManage }: { options: string[]; value: string[]; onChange: (v: string[]) => void; onManage: () => void }) {
  const [open, setOpen] = useState(false);
  const all = [...new Set([...value, ...options])];
  const toggle = (t: string) => onChange(value.includes(t) ? value.filter(x => x !== t) : [...value, t]);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(o => !o)} className={inputCls + ' text-right flex items-center justify-between gap-2 min-h-[38px]'}>
        <span className="flex flex-wrap gap-1">
          {value.length ? value.map((t, i) => (
            <span key={t} className="bg-blue-50 text-blue-700 rounded-full px-2 py-0.5 text-xs">{t}{i === 0 && value.length > 1 ? ' (ראשי)' : ''}</span>
          )) : <span className="text-gray-400">בחרו אפיק אחד או יותר…</span>}
        </span>
        <span className="text-gray-400 text-xs">▾</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 w-full bg-white border rounded-lg shadow-lg max-h-60 overflow-y-auto">
            {!all.length && <div className="p-3 text-gray-400 text-sm">אין אפיקים. הקימו אפיק ב"ניהול אפיקים".</div>}
            {all.map(t => (
              <label key={t} className="flex items-center gap-2 px-3 py-2 hover:bg-blue-50 cursor-pointer">
                <input type="checkbox" checked={value.includes(t)} onChange={() => toggle(t)} />{t}
              </label>
            ))}
            <button type="button" className="w-full text-right px-3 py-2 text-blue-600 border-t hover:bg-gray-50" onClick={() => { setOpen(false); onManage(); }}>ניהול אפיקים…</button>
          </div>
        </>
      )}
      {value.length > 1 && <p className="text-xs text-gray-400 mt-1">האפיק הראשון שנבחר הוא הראשי; האפיון יופיע בטאב של כל אחד מהאפיקים.</p>}
    </div>
  );
}
