'use client';
// PUSH-NOTIF — כפתור בסרגל העליון: הפעלה/כיבוי של התראות מערכת (Web Push) במחשב הזה.
import { useCallback, useEffect, useState } from 'react';
import { MonitorSmartphone } from 'lucide-react';

type State = 'hidden' | 'off' | 'on' | 'denied' | 'busy';

const b64ToUint8 = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

export default function PushToggle({ row = false }: { row?: boolean }) {
  const [state, setState] = useState<State>('hidden');

  const getReg = () => navigator.serviceWorker.register('/sw.js', { scope: '/' });

  const refresh = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState('hidden');
    const cfg = await fetch('/api/push/key').then(r => r.json()).catch(() => null);
    if (!cfg?.enabled) return setState('hidden'); // השרת לא מוגדר עם מפתחות — הכפתור לא מוצג
    if (Notification.permission === 'denied') return setState('denied');
    const reg = await getReg();
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') {
      // רענון שקט של הרישום בשרת (למשל אם התחלף משתמש באותו דפדפן)
      fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) }).catch(() => {});
      return setState('on');
    }
    setState('off');
  }, []);

  useEffect(() => { refresh().catch(() => setState('hidden')); }, [refresh]);

  const enable = async () => {
    setState('busy');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return setState(perm === 'denied' ? 'denied' : 'off');
      const { key } = await fetch('/api/push/key').then(r => r.json());
      const reg = await getReg();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(key) }));
      const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) });
      setState(r.ok ? 'on' : 'off');
    } catch { setState('off'); }
  };

  const disable = async () => {
    setState('busy');
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
    } finally { setState('off'); }
  };

  if (state === 'hidden') return null;
  const title = state === 'on' ? 'התראות מערכת במחשב פעילות — לחיצה לכיבוי'
    : state === 'denied' ? 'ההתראות חסומות בדפדפן. יש לאפשר אותן בהגדרות האתר'
    : 'הפעלת התראות מערכת במחשב (גם כשהלשונית סגורה)';
  const onClick = state === 'on' ? disable : state === 'off' ? enable : undefined;
  if (row) {
    return (
      <button onClick={onClick} disabled={state === 'busy' || state === 'denied'} title={title} aria-label={title}
        className="w-full flex items-center justify-between gap-3 px-4 py-2 border-b bg-white text-start disabled:opacity-50">
        <span className="flex items-center gap-2 text-xs text-gray-600"><MonitorSmartphone size={14} />התראות מערכת במחשב{state === 'denied' ? ' (חסום בדפדפן)' : ''}</span>
        <span className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${state === 'on' ? 'bg-blue-500' : 'bg-gray-300'}`}>
          <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${state === 'on' ? '-translate-x-4' : '-translate-x-0.5'}`} />
        </span>
      </button>
    );
  }
  return (
    <button onClick={onClick} disabled={state === 'busy' || state === 'denied'}
      title={title} aria-label={title}
      className={`relative p-2 rounded-lg transition-colors disabled:opacity-40 ${state === 'on' ? 'text-green-600 hover:bg-green-50' : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'}`}>
      <MonitorSmartphone size={18} />
      {state === 'on' && <span className="absolute top-1 left-1 w-2 h-2 rounded-full bg-green-500" />}
    </button>
  );
}
