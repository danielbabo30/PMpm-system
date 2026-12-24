'use client';

import { useState, useEffect, useCallback } from 'react';
import { Plus, Circle, CheckCircle2, ChevronDown, ChevronLeft, MoreHorizontal, Link2, Check, ExternalLink } from 'lucide-react';
import { useTaskModal } from '@/lib/taskModalContext';
import type { Task } from '@/lib/types';
import { TEAM_LABELS, PRIORITY_LABELS, PRIORITY_COLORS } from '@/lib/constants';

const TRANSFERS = [
  { label: 'העבר לאיפיון', team: 'Specification', status: 'Awaiting Spec' },
  { label: 'העבר לעיצוב',  team: 'Design',         status: 'Awaiting UX'   },
  { label: 'העבר לפיתוח',  team: 'Development',    status: 'Awaiting Dev'  },
] as const;

type Scope = 'limor' | 'internal' | 'infra';

const TAGS = [
  { key: 'spec', label: 'איפיון', cls: 'bg-violet-500 text-white' },
  { key: 'ux',   label: 'UX/UI',  cls: 'bg-pink-500 text-white'     },
  { key: 'dev',  label: 'פיתוח',  cls: 'bg-teal-500 text-white'     },
] as const;

const scopeOf = (t: Task): Scope => (t.mgmt_scope === 'internal' || t.mgmt_scope === 'infra' ? t.mgmt_scope : 'limor');

export default function ManagementBoardPage() {
  const { openTask } = useTaskModal();
  const [tasks,   setTasks]   = useState<Task[]>([]);
  const [frozen,  setFrozen]  = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [titles,  setTitles]  = useState<Record<Scope, string>>({ limor: '', internal: '', infra: '' });
  const [showDone,   setShowDone]   = useState<Record<Scope, boolean>>({ limor: false, internal: false, infra: false });
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyLink = async (id: string) => {
    const url = `${window.location.origin}/?task=${id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(cur => (cur === id ? null : cur)), 1500);
  };

  const load = useCallback(async () => {
    try {
      const [res, frozenRes] = await Promise.all([
        fetch('/api/tasks?team=Management'),
        fetch('/api/tasks?frozen=1'),
      ]);
      const data = await res.json();
      const frozenData = await frozenRes.json();
      setTasks(Array.isArray(data) ? data.filter((t: Task) => !t.is_frozen) : []);
      setFrozen(Array.isArray(frozenData) ? frozenData : []);
    } catch (e) {
      console.error('load management tasks error', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const patch = async (id: string, body: object) => {
    await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    load();
  };

  const addTask = async (scope: Scope) => {
    const t = titles[scope].trim();
    if (!t) return;
    setTitles(prev => ({ ...prev, [scope]: '' }));
    await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: t, responsible_team: 'Management', status: 'Mgmt New', priority: 'Medium', mgmt_scope: scope }),
    });
    load();
  };

  const toggleTag = (task: Task, key: string) => {
    const cur = task.mgmt_tags ?? [];
    patch(task.id, { mgmt_tags: cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key] });
  };

  const sorted = [...tasks].sort((a, b) => a.sort_order - b.sort_order);
  const listFor = (scope: Scope) => sorted.filter(t => scopeOf(t) === scope);

  const Row = ({ task }: { task: Task }) => {
    const isDone = task.status === 'Mgmt Approved';
    const isOpen = expandedId === task.id;
    return (
      <div className="group relative bg-white rounded-lg border border-slate-200 shadow-sm hover:border-slate-300 transition-colors">
      <div className="flex items-start gap-3 px-3 py-3">
        <button
          onClick={() => patch(task.id, { status: isDone ? 'Mgmt New' : 'Mgmt Approved' })}
          aria-label={isDone ? 'סמן כלא הושלם' : 'סמן כהושלם'}
          className={`mt-0.5 ${isDone ? 'text-indigo-500' : 'text-gray-300 hover:text-indigo-400'}`}
        >
          {isDone ? <CheckCircle2 size={20} /> : <Circle size={20} />}
        </button>

        <button onClick={() => setExpandedId(isOpen ? null : task.id)} aria-expanded={isOpen} className="flex-1 min-w-0 text-right">
          <div className={`text-sm ${isDone ? 'line-through text-gray-400' : 'text-slate-800'}`}>
            {task.title || 'ללא כותרת'}
          </div>
          {(task.status === 'Mgmt Awaiting Client' || (task.priority && task.priority !== 'Medium') || (scopeOf(task) === 'internal' && (task.mgmt_tags?.length ?? 0) > 0)) && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              {scopeOf(task) === 'internal' && TAGS.filter(tg => task.mgmt_tags?.includes(tg.key)).map(tg => (
                <span key={tg.key} className={`text-[11px] px-1.5 py-0.5 rounded-full font-medium ${tg.cls}`}>{tg.label}</span>
              ))}
              {task.status === 'Mgmt Awaiting Client' && (
                <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">ממתין ללקוח</span>
              )}
              {task.priority && task.priority !== 'Medium' && (
                <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${PRIORITY_COLORS[task.priority] ?? ''}`}>
                  {PRIORITY_LABELS[task.priority] ?? task.priority}
                </span>
              )}
            </div>
          )}
        </button>

        <button
          onClick={() => copyLink(task.id)}
          title="העתק קישור למשימה"
          aria-label="העתק קישור למשימה"
          className={`p-1 rounded ${copiedId === task.id ? 'text-green-600' : 'text-gray-300 hover:text-gray-600 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
        >
          {copiedId === task.id ? <Check size={17} /> : <Link2 size={17} />}
        </button>

        {!isDone && (
          <div className="relative">
            <button
              onClick={() => setMenuFor(menuFor === task.id ? null : task.id)}
              aria-label="עוד פעולות"
              className="p-1 text-gray-300 hover:text-gray-600 rounded opacity-0 group-hover:opacity-100 focus:opacity-100"
            >
              <MoreHorizontal size={18} />
            </button>
            {menuFor === task.id && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuFor(null)} />
                <div className="absolute left-0 top-full mt-1 z-20 w-44 bg-white border border-gray-200 rounded-lg shadow-lg py-1 text-sm">
                  {task.status !== 'Mgmt Awaiting Client' ? (
                    <button className="w-full text-right px-3 py-1.5 hover:bg-gray-50"
                      onClick={() => { setMenuFor(null); patch(task.id, { status: 'Mgmt Awaiting Client' }); }}>
                      סמן כממתין ללקוח
                    </button>
                  ) : (
                    <button className="w-full text-right px-3 py-1.5 hover:bg-gray-50"
                      onClick={() => { setMenuFor(null); patch(task.id, { status: 'Mgmt New' }); }}>
                      החזר לרשימה
                    </button>
                  )}
                  {(['limor', 'internal', 'infra'] as Scope[]).filter(sc => sc !== scopeOf(task)).map(sc => (
                    <button key={sc} className="w-full text-right px-3 py-1.5 hover:bg-gray-50"
                      onClick={() => { setMenuFor(null); patch(task.id, { mgmt_scope: sc }); }}>
                      {sc === 'limor' ? 'העבר למול לימור' : sc === 'internal' ? 'העבר לפנימיות' : 'העבר לתשתיות'}
                    </button>
                  ))}
                  {scopeOf(task) === 'internal' && (
                    <>
                      <div className="border-t border-gray-100 my-1" />
                      <div className="px-3 py-1 text-[11px] text-gray-400">תגיות</div>
                      {TAGS.map(tg => (
                        <button key={tg.key} className="w-full text-right px-3 py-1.5 hover:bg-gray-50 flex items-center gap-2"
                          onClick={() => toggleTag(task, tg.key)}>
                          <span className={`w-4 text-center ${task.mgmt_tags?.includes(tg.key) ? 'text-indigo-600' : 'text-transparent'}`}>✓</span>
                          {tg.label}
                        </button>
                      ))}
                    </>
                  )}
                  <div className="border-t border-gray-100 my-1" />
                  {TRANSFERS.map(({ label, team, status }) => (
                    <button key={team} className="w-full text-right px-3 py-1.5 hover:bg-indigo-50 hover:text-indigo-700"
                      onClick={() => { setMenuFor(null); patch(task.id, { responsible_team: team, status }); }}>
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {isOpen && (
        <div className="border-t border-slate-100 px-4 py-3 bg-slate-50/70 rounded-b-lg">
          {task.description ? (
            <div
              className="text-sm text-slate-600 leading-relaxed max-h-60 overflow-y-auto [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pr-5 [&_ol]:pr-5"
              dangerouslySetInnerHTML={{ __html: task.description }}
            />
          ) : (
            <div className="text-sm text-slate-400">אין תיאור</div>
          )}
          <button
            onClick={() => openTask(task.id, load)}
            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800"
          >
            <ExternalLink size={13} /> פתח משימה מלאה
          </button>
        </div>
      )}
      </div>
    );
  };

  const SectionToggle = ({ label, count, openState, onToggle }: { label: string; count: number; openState: boolean; onToggle: () => void }) => (
    <button onClick={onToggle} className="flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-800 mt-6 mb-2 text-slate-600">
      {openState ? <ChevronDown size={16} /> : <ChevronLeft size={16} />}
      {label}
      <span className="text-xs font-normal text-gray-400">{count}</span>
    </button>
  );

  return (
    <div className="h-full overflow-y-auto bg-gray-200" dir="rtl">
      <div className="flex items-start gap-8 px-8 py-8">
        {/* Right: two task lists */}
        <div className="flex-1 min-w-0 max-w-6xl grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-6">
          {([
            { scope: 'limor' as Scope,    heading: 'משימות מול לימור' },
            { scope: 'internal' as Scope, heading: 'משימות פנימיות'  },
            { scope: 'infra' as Scope,    heading: 'תשתיות'          },
          ]).map(({ scope, heading }) => {
            const all  = listFor(scope);
            const open = all.filter(t => t.status !== 'Mgmt Approved');
            const done = all.filter(t => t.status === 'Mgmt Approved');
            return (
              <div key={scope} className={`min-w-0 rounded-2xl border p-4 ${'bg-gray-100 border-gray-300/70'}`}>
                <div className="flex items-baseline gap-2 mb-3">
                  <h1 className={`text-lg font-bold ${scope === 'limor' ? 'text-indigo-900' : 'text-emerald-900'}`}>{heading}</h1>
                  <span className="text-xs text-slate-500">{open.length} פתוחות</span>
                </div>

                <div className="flex items-center gap-3 bg-white border border-slate-200 shadow-sm rounded-lg px-3 py-3 mb-4 focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100">
                  <Plus size={20} className="text-indigo-500" />
                  <input
                    value={titles[scope]}
                    onChange={e => setTitles(prev => ({ ...prev, [scope]: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter') addTask(scope); }}
                    placeholder="הוסף משימה"
                    className="flex-1 text-sm text-slate-800 bg-transparent outline-none placeholder:text-slate-400"
                  />
                </div>

                {loading ? (
                  <div className="text-center text-slate-400 py-10">טוען...</div>
                ) : (
                  <>
                    <div className="flex flex-col gap-1.5">
                      {open.map(t => <Row key={t.id} task={t} />)}
                      {open.length === 0 && (
                        <div className="text-center text-sm text-slate-400 py-10">אין משימות פתוחות</div>
                      )}
                    </div>
                    {done.length > 0 && (
                      <>
                        <SectionToggle label="הושלמו" count={done.length} openState={showDone[scope]}
                          onToggle={() => setShowDone(prev => ({ ...prev, [scope]: !prev[scope] }))} />
                        {showDone[scope] && <div className="flex flex-col gap-1.5">{done.map(t => <Row key={t.id} task={t} />)}</div>}
                      </>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Left: frozen tasks */}
        <aside className="hidden lg:block w-80 flex-shrink-0 mr-auto mt-1 bg-white border border-slate-200 shadow-sm rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 bg-sky-50">
            <span className="text-sm font-bold text-sky-800">❄ מוקפאות</span>
            <span className="text-xs text-sky-600">{frozen.length}</span>
            <span className="text-[11px] text-sky-500 mr-auto">מכל הצוותים</span>
          </div>
          <div className="p-2 flex flex-col gap-1.5 max-h-[calc(100vh-10rem)] overflow-y-auto">
            {frozen.map(t => (
              <button key={t.id} onClick={() => openTask(t.id, load)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-right hover:bg-slate-50">
                <span className="text-xs text-slate-400 tabular-nums">#{t.id}</span>
                <span className="flex-1 text-sm text-slate-800 leading-snug">{t.title}</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {TEAM_LABELS[t.responsible_team] ?? t.responsible_team}
                </span>
              </button>
            ))}
            {frozen.length === 0 && (
              <div className="text-center text-xs text-slate-400 py-8">אין משימות מוקפאות</div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
