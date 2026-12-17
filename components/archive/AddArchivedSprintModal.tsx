'use client';

import { useState, useEffect, useMemo } from 'react';

interface OrphanTask { id: string; title: string; responsible_team: string }

export default function AddArchivedSprintModal({
  onClose, onCreated,
}: { onClose: () => void; onCreated: () => void }) {
  const [number, setNumber]   = useState('');
  const [name, setName]       = useState('');
  const [start, setStart]     = useState('');
  const [freeze, setFreeze]   = useState('');
  const [preprod, setPreprod] = useState('');
  const [prod, setProd]       = useState('');
  const [orphans, setOrphans] = useState<OrphanTask[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch]   = useState('');
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');

  useEffect(() => {
    fetch('/api/archive/orphans')
      .then(r => r.json())
      .then(d => setOrphans(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, []);

  const visible = useMemo(
    () => orphans.filter(t => !search || t.title.includes(search) || t.id.includes(search)),
    [orphans, search],
  );

  const toggle = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const save = async () => {
    setError('');
    if (!number && !name.trim()) { setError('יש להזין מספר או שם ספרינט'); return; }
    setSaving(true);
    const res = await fetch('/api/archive/sprints', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sprint_number: number, name,
        start_date: start, code_freeze_date: freeze, preprod_date: preprod, prod_date: prod,
        task_ids: Array.from(selected),
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || 'שגיאה בשמירה');
      return;
    }
    onCreated();
    onClose();
  };

  const input = 'border rounded-lg px-3 py-2 text-sm w-full';

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
        dir="rtl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h3 className="font-bold text-gray-800">הוספת ספרינט לארכיון</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 px-2">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">מספר ספרינט</label>
              <input type="number" className={input} value={number} onChange={e => setNumber(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">שם (אופציונלי)</label>
              <input className={input} value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">תחילת פיתוח</label>
              <input type="date" className={input} value={start} onChange={e => setStart(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">קוד פריז / הושלם</label>
              <input type="date" className={input} value={freeze} onChange={e => setFreeze(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">Preprod</label>
              <input type="date" className={input} value={preprod} onChange={e => setPreprod(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600">Prod</label>
              <input type="date" className={input} value={prod} onChange={e => setProd(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-700">
                שיוך משימות שבארכיון ללא ספרינט ({selected.size} נבחרו)
              </span>
            </div>
            <input
              className={input}
              placeholder="חיפוש משימה..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <div className="border rounded-lg max-h-56 overflow-y-auto divide-y divide-gray-50">
              {visible.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-4">אין משימות בארכיון ללא ספרינט</p>
              )}
              {visible.map(t => (
                <label key={t.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-blue-50/50">
                  <input type="checkbox" checked={selected.has(t.id)} onChange={() => toggle(t.id)} />
                  <span className="text-xs text-gray-400 shrink-0">#{t.id}</span>
                  <span className="truncate">{t.title}</span>
                </label>
              ))}
            </div>
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>

        <div className="flex gap-2 px-6 py-4 border-t">
          <button
            onClick={save}
            disabled={saving}
            className="bg-blue-500 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-600 disabled:opacity-50"
          >
            {saving ? 'שומר...' : 'שמור'}
          </button>
          <button onClick={onClose} className="text-sm text-gray-400 px-4 py-2 hover:text-gray-600">ביטול</button>
        </div>
      </div>
    </div>
  );
}
