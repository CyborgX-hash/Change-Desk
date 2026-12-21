import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { NotificationItem } from '../types';
import { formatDateTime } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  DepartmentBadge,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader
} from '../components/ui';
import p from '../styles/pages.module.css';

export function NotificationsPage() {
  const { showToast } = useToast();
  const { setUnreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/notifications',
        { params: unreadOnly ? { unreadOnly: true } : undefined }
      );
      setItems(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, setUnreadCount]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id: string) => {
    try {
      await markAsRead(id);
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllAsRead();
      showToast('All notifications marked as read.', 'success');
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const hasUnread = items.some((i) => !i.isRead);

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="In-app alerts generated automatically when relevant specification changes are approved."
        actions={
          <>
            <Button
              variant={unreadOnly ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setUnreadOnly((u) => !u)}
            >
              {unreadOnly ? 'Showing unread' : 'Unread only'}
            </Button>
            {hasUnread && (
              <Button variant="secondary" size="sm" onClick={handleMarkAll}>
                <CheckCheck size={14} />
                Mark all read
              </Button>
            )}
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading && <LoadingState label="Loading notifications..." />}

      {!loading && !error && (
        <Card padding={false}>
          {items.length === 0 ? (
            <EmptyState
              icon={<Bell size={22} />}
              title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
              description="Approved changes impacting your department will deliver alerts here."
            />
          ) : (
            <div className={p.simpleList}>
              {items.map((n) => (
                <div
                  key={n.id}
                  className={p.simpleListItem}
                  style={{
                    background: n.isRead ? undefined : 'var(--color-accent-light)'
                  }}
                >
                  <div className={p.itemMain}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className={p.itemTitle}>{n.title}</span>
                      <DepartmentBadge department={n.department} />
                      {!n.isRead && <Badge tone="info">Unread</Badge>}
                    </div>
                    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', marginTop: 3 }}>
                      {n.message}
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
                      <span className={p.itemMeta}>{formatDateTime(n.createdAt)}</span>
                      <Link
                        to="/approved"
                        className={p.sectionLink}
                        onClick={() => {
                          if (!n.isRead) {
                            markAsRead(n.id).catch(() => {});
                          }
                        }}
                      >
                        View approved feed
                      </Link>
                    </div>
                  </div>
                  {!n.isRead && (
                    <Button size="sm" variant="secondary" onClick={() => handleMarkRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
