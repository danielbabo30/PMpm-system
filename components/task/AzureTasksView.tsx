'use client';
// AZURE-DEV-BTN (experimental) — child tasks of the linked Azure DevOps US

import { useEffect, useState } from 'react';
import { ExternalLink, Bug, ClipboardList } from 'lucide-react';

interface Item { id: number; title: string; state: string; type: string; assignee: string | null; remaining: number | null; url: string }

const STATE_STYLE: Record<string, string> = {
  New: 'bg-gray-100 text-gray-600', 'To Do': 'bg-gray-100 text-gray-600',
  Active: 'bg-blue-100 text-blue-700', 'In Progress': 'bg-blue-100 text-blue-700', Committed: 'bg-blue-100 text-blue-700',
  Resolved: 'bg-amber-100 text-amber-700',
  Done: 'bg-green-100 text-green-700', Closed: 'bg-green-100 text-green-700',
  Removed: 'bg-red-100 text-red-600',
};

export default function AzureTasksView({ taskId, usLink }: { taskId: string; usLink: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [usId, setUsId] = useState('');
  const [error, setError] = useState('');
    const [syncMsg, setSyncMsg] = useState('');

  const syncRemaining = async () => {
    setSyncMsg('');
    try {
      const r = await fetch('/api/azure/sync-remaining', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ taskId }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setSyncMsg(d.error ?? 'העדכון נכשל'); return; }
      const ok = (d.applied as { side: string; name: string; hours: number }[]).map(a => `${a.name} (${a.side === 'backend' ? 'BE' : 'FE'}): ${a.hours}h`);
      setSyncMsg([ok.length ? `עודכן — ${ok.join(' · ')}` : 'לא עודכן דבר', ...(d.skipped ?? []).map((x: string) => `דולג: ${x}`)].join('\n'));
    } catch { setSyncMsg('שגיאת רשת'); }
  };

  useEffect(() => {
    fetch(`/api/azure/children?taskId=${encodeURIComponent(taskId)}`)
      .then(async r => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error ?? 'טעינה נכשלה');
        setItems(d.items); setUsId(String(d.usId));
        if (d.items?.length) syncRemaining(); // auto-sync each developer's remaining hours into the task
      })
      .catch(e => setError(e.message));
  }, [taskId]);

  const UNASSIGNED = 'לא משויך';
  const groups = (() => {
    const m = new Map<string, Item[]>();
    for (const i of items ?? []) { const k = i.assignee ?? UNASSIGNED; m.set(k, [...(m.get(k) ?? []), i]); }
    return [...m.entries()]
      .map(([name, its]) => ({ name, items: its, total: Math.round(its.reduce((n, i) => n + (i.remaining ?? 0), 0) * 100) / 100 }))
      .sort((a, b) => (a.name === UNASSIGNED ? 1 : b.name === UNASSIGNED ? -1 : a.name.localeCompare(b.name, 'he')));
  })();

  return (
    <div dir="rtl">
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-gray-500">US {usId}{items ? ` · ${items.length} משימות ב-Azure DevOps` : ''}</p>
        <a href={usLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-[#0078d4] hover:bg-blue-50 rounded-lg px-2 py-1.5">
          <ExternalLink size={14} /> פתח US
        </a>
      </div>
      {syncMsg && <p className="text-xs text-gray-600 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 mb-3 whitespace-pre-line">{syncMsg}</p>}
      {error ? <p className="text-sm text-red-600">{error}</p>
        : !items ? <p className="text-sm text-gray-400">טוען...</p>
        : items.length === 0 ? <p className="text-sm text-gray-400">אין משימות משויכות ל-US הזה.</p>
        : (
          <div className="flex flex-col gap-5">
            {groups.map(g => (
              <div key={g.name}>
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mb-1">
                  <span className="font-semibold text-sm text-gray-800">{g.name} <span className="text-xs font-normal text-gray-400">· {g.items.length} משימות</span></span>
                  <span className="text-sm font-semibold text-[#0078d4]">נותרו {g.total}h</span>
                </div>
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-gray-400 text-right border-b">
                    <th className="py-2 font-medium w-8"></th><th className="font-medium w-20">מספר</th><th className="font-medium">כותרת</th><th className="font-medium w-20">Remaining</th><th className="font-medium w-24">סטטוס</th>
                  </tr></thead>
                  <tbody>
                    {g.items.map(i => (
                      <tr key={i.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="py-2" title={i.type}>
                          {i.type === 'Bug' ? <Bug size={15} className="text-red-500" /> : <ClipboardList size={15} className="text-amber-500" />}
                        </td>
                        <td className="py-2 font-mono text-xs"><a href={i.url} target="_blank" rel="noopener noreferrer" className="text-[#0078d4] hover:underline">{i.id}</a></td>
                        <td className="py-2 text-gray-800">{i.title}</td>
                        <td className="py-2 text-xs text-gray-600">{i.remaining ?? '—'}</td>
                        <td className="py-2"><span className={`text-xs px-2 py-0.5 rounded-full ${STATE_STYLE[i.state] ?? 'bg-gray-100 text-gray-600'}`}>{i.state}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            <div className="flex items-center justify-between border-t pt-3 text-sm font-semibold text-gray-700">
              <span>סה״כ</span><span className="text-[#0078d4]">נותרו {groups.reduce((n, g) => n + g.total, 0)}h</span>
            </div>
          </div>
        )}
    </div>
  );
}
