import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { api } from '../api/client';
import { NotificationItem } from '../types';
import { useAuth } from './AuthContext';

interface NotificationContextValue {
  unreadCount: number;
  recent: NotificationItem[];
  refreshNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [recent, setRecent] = useState<NotificationItem[]>([]);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setUnreadCount(0);
      setRecent([]);
      return;
    }
    try {
      const res = await api.get<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/notifications'
      );
      setUnreadCount(res.data.unreadCount);
      setRecent(res.data.notifications.slice(0, 6));
    } catch {
      // ignore background poll failures
    }
  }, [user]);

  useEffect(() => {
    refreshNotifications();
    if (!user) return;
    const interval = window.setInterval(refreshNotifications, 30000);
    return () => window.clearInterval(interval);
  }, [user, refreshNotifications]);

  const markAsRead = useCallback(
    async (id: string) => {
      await api.patch(`/notifications/${id}/read`);
      await refreshNotifications();
    },
    [refreshNotifications]
  );

  const markAllAsRead = useCallback(async () => {
    await api.post('/notifications/read-all');
    await refreshNotifications();
  }, [refreshNotifications]);

  return (
    <NotificationContext.Provider
      value={{ unreadCount, recent, refreshNotifications, markAsRead, markAllAsRead }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
