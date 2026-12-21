import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  ClipboardCheck,
  FileText,
  FolderKanban
} from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { DashboardSummary } from '../types';
import { formatFileSize, formatRelativeTime, formatRole } from '../utils/format';
import {
  Card,
  DepartmentBadge,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader
} from '../components/ui';
import p from '../styles/pages.module.css';

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<DashboardSummary>('/dashboard/summary');
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!user) return null;
  const isDeptUser = user.role === 'MARKETING' || user.role === 'SALES';

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user.fullName}`}
        description={`${user.organisation.name} · ${formatRole(user.role)} workspace`}
        actions={
          <>
            <Link to="/projects">
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 36,
                  padding: '0 14px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border-strong)',
                  background: 'var(--color-bg-surface)',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 500
                }}
              >
                <FolderKanban size={15} />
                View Projects
              </span>
            </Link>
            {user.role === 'REVIEWER' && (
              <Link to="/review">
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 36,
                    padding: '0 14px',
                    borderRadius: 6,
                    background: 'var(--color-primary)',
                    color: '#fff',
                    fontSize: 'var(--text-sm)',
                    fontWeight: 500
                  }}
                >
                  <ClipboardCheck size={15} />
                  Open Review Queue
                </span>
              </Link>
            )}
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading && <LoadingState label="Loading workspace overview..." />}

      {!loading && data && (
        <>
          <div className={p.kpiGrid}>
            <div className={p.kpiCard}>
              <div className={p.kpiTop}>
                <span>Projects</span>
                <FolderKanban size={15} />
              </div>
              <div className={p.kpiValue}>{data.metrics.totalProjects}</div>
              <div className={p.kpiFoot}>{data.metrics.totalDocuments} tracked documents</div>
            </div>

            {!isDeptUser ? (
              <div className={p.kpiCard}>
                <div className={p.kpiTop}>
                  <span>Pending Reviews</span>
                  <ClipboardCheck size={15} />
                </div>
                <div className={p.kpiValue}>{data.metrics.pendingReviews}</div>
                <div className={p.kpiFoot}>Awaiting reviewer decision</div>
              </div>
            ) : (
              <div className={p.kpiCard}>
                <div className={p.kpiTop}>
                  <span>Department Scope</span>
                  <CheckCheck size={15} />
                </div>
                <div className={p.kpiValue}>{formatRole(user.role)}</div>
                <div className={p.kpiFoot}>Approved updates only</div>
              </div>
            )}

            <div className={p.kpiCard}>
              <div className={p.kpiTop}>
                <span>Approved Changes</span>
                <CheckCheck size={15} />
              </div>
              <div className={p.kpiValue}>{data.metrics.approvedChanges}</div>
              <div className={p.kpiFoot}>
                {isDeptUser ? `Relevant to ${formatRole(user.role)}` : 'Published to official feed'}
              </div>
            </div>

            <div className={p.kpiCard}>
              <div className={p.kpiTop}>
                <span>Unread Alerts</span>
                <Bell size={15} />
              </div>
              <div className={p.kpiValue}>{data.metrics.unreadNotifications}</div>
              <div className={p.kpiFoot}>In-app notifications</div>
            </div>
          </div>

          <div className={p.twoCol}>
            {!isDeptUser && (
              <Card padding={false}>
                <div className={p.sectionHeader}>
                  <h2 className={p.sectionTitle}>Pending Review Queue</h2>
                  <Link to="/review" className={p.sectionLink}>
                    View all <ArrowRight size={13} />
                  </Link>
                </div>
                {data.pendingQueuePreview.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardCheck size={20} />}
                    title="Queue is clear"
                    description="No AI-detected changes are waiting for review right now."
                  />
                ) : (
                  <div className={p.simpleList}>
                    {data.pendingQueuePreview.map((item) => (
                      <Link key={item.id} to="/review" className={p.simpleListItem}>
                        <div className={p.itemMain}>
                          <span className={p.itemTitle}>{item.field}</span>
                          <span className={p.itemMeta}>
                            {item.project.name} · {item.oldValue} → {item.newValue}
                          </span>
                        </div>
                        <div className={p.chipGroup}>
                          {item.affectedDepartments.map((d) => (
                            <DepartmentBadge key={d} department={d} />
                          ))}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            )}

            <Card padding={false}>
              <div className={p.sectionHeader}>
                <h2 className={p.sectionTitle}>Recent Approved Changes</h2>
                <Link to="/approved" className={p.sectionLink}>
                  Official feed <ArrowRight size={13} />
                </Link>
              </div>
              {data.recentApprovedChanges.length === 0 ? (
                <EmptyState
                  icon={<CheckCheck size={20} />}
                  title="No approved changes yet"
                  description="Approved specification changes will appear here once signed off by a reviewer."
                />
              ) : (
                <div className={p.simpleList}>
                  {data.recentApprovedChanges.map((item) => (
                    <Link key={item.id} to="/approved" className={p.simpleListItem}>
                      <div className={p.itemMain}>
                        <span className={p.itemTitle}>
                          {item.field}: {item.oldValue} → {item.newValue}
                        </span>
                        <span className={p.itemMeta}>
                          {item.project.name} · {item.suggestedAction}
                        </span>
                      </div>
                      <div className={p.chipGroup}>
                        {item.affectedDepartments.map((d) => (
                          <DepartmentBadge key={d} department={d} />
                        ))}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card padding={false}>
              <div className={p.sectionHeader}>
                <h2 className={p.sectionTitle}>Recent Document Uploads</h2>
                <Link to="/projects" className={p.sectionLink}>
                  Projects <ArrowRight size={13} />
                </Link>
              </div>
              {data.recentUploads.length === 0 ? (
                <EmptyState
                  icon={<FileText size={20} />}
                  title="No uploads yet"
                  description="Upload a project brief inside a project to start tracking revisions."
                />
              ) : (
                <div className={p.simpleList}>
                  {data.recentUploads.map((u) => (
                    <Link
                      key={u.id}
                      to={`/documents/${u.document.id}`}
                      className={p.simpleListItem}
                    >
                      <div className={p.itemMain}>
                        <span className={p.itemTitle}>
                          {u.document.title}{' '}
                          <span className="mono" style={{ color: 'var(--color-primary)' }}>
                            v{u.versionNumber}
                          </span>
                        </span>
                        <span className={p.itemMeta}>
                          {u.project.name} · {u.originalFilename} ({formatFileSize(u.fileSizeBytes)}) ·{' '}
                          {u.uploadedBy.fullName}
                        </span>
                      </div>
                      <span className={p.itemMeta}>{formatRelativeTime(u.createdAt)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card padding={false}>
              <div className={p.sectionHeader}>
                <h2 className={p.sectionTitle}>Recent Notifications</h2>
                <Link to="/notifications" className={p.sectionLink}>
                  View all <ArrowRight size={13} />
                </Link>
              </div>
              {data.recentNotifications.length === 0 ? (
                <EmptyState
                  icon={<Bell size={20} />}
                  title="No notifications"
                  description="Department alerts are generated automatically when a relevant change is approved."
                />
              ) : (
                <div className={p.simpleList}>
                  {data.recentNotifications.map((n) => (
                    <Link key={n.id} to="/notifications" className={p.simpleListItem}>
                      <div className={p.itemMain}>
                        <span className={p.itemTitle}>{n.title}</span>
                        <span className={p.itemMeta}>{n.message}</span>
                      </div>
                      <span className={p.itemMeta}>{formatRelativeTime(n.createdAt)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
