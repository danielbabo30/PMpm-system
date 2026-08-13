'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { Notification } from '@/lib/types';

interface NotificationsCtx {
  open: boolean;
  toggle: () => void;
  notifications: Notification[];
  unreadCount: number;
  refresh: () => void;
  toastQueue: Notification[];
  dismissToast: (id: number) => void;
}

const Ctx = createContext<NotificationsCtx>({
  open: false,
  toggle: () => {},
  notifications: [],
  unreadCount: 0,
  refresh: () => {},
  toastQueue: [],
  dismissToast: () => {},
});

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [toastQueue, setToastQueue] = useState<Notification[]>([]);
  const seenIds = useRef<Set<number>>(new Set());
  const initialized = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications');
      if (!res.ok) return;
      const fetched: Notification[] = await res.json();
      setNotifications(fetched);

      if (!initialized.current) {
        // First load — just record existing IDs, don't toast them
        fetched.forEach(n => seenIds.current.add(n.id));
        initialized.current = true;
        return;
      }

      // Find genuinely new unread notifications
      const newOnes = fetched.filter(n => !n.is_read && !seenIds.current.has(n.id));
      newOnes.forEach(n => seenIds.current.add(n.id));
      if (newOnes.length > 0) {
        setToastQueue(prev => [...prev, ...newOnes]);
      }
    } catch {}
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 15_000);
    return () => clearInterval(id);
  }, [refresh]);

  const dismissToast = useCallback((id: number) => {
    setToastQueue(prev => prev.filter(n => n.id !== id));
    // Mark as read in background
    fetch(`/api/notifications/${id}`, { method: 'PATCH' }).then(() => refresh());
  }, [refresh]);

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <Ctx.Provider value={{ open, toggle: () => setOpen(o => !o), notifications, unreadCount, refresh, toastQueue, dismissToast }}>
      {children}
    </Ctx.Provider>
  );
}

export const useNotifications = () => useContext(Ctx);
