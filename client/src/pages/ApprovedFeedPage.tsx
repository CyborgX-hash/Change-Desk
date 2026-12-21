import { useCallback, useEffect, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ChangeRecord } from '../types';
import { formatRole } from '../utils/format';
import { Card, EmptyState, ErrorBanner, LoadingState, PageHeader } from '../components/ui';
import { ChangeCard } from '../components/ChangeCard';
import p from '../styles/pages.module.css';

export function ApprovedFeedPage() {
  const { user } = useAuth();
  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isDeptUser = user?.role === 'MARKETING' || user?.role === 'SALES';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params =
        !isDeptUser && departmentFilter !== 'ALL'
          ? { department: departmentFilter }
          : undefined;
      const res = await api.get<{ changes: ChangeRecord[] }>('/changes/approved', { params });
      setChanges(res.data.changes);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [departmentFilter, isDeptUser]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Official Approved Feed"
        description={
          isDeptUser
            ? `Showing approved changes affecting ${formatRole(user!.role)} in ${user!.organisation.name}.`
            : `Single source of truth for reviewer-approved changes in ${user?.organisation.name}.`
        }
      />

      {!isDeptUser && (
        <div className={p.filterBar}>
          <select
            className={p.select}
            style={{ width: 210 }}
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
          >
            <option value="ALL">All departments</option>
            <option value="MARKETING">Marketing</option>
            <option value="SALES">Sales</option>
          </select>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading && <LoadingState label="Loading approved changes..." />}

      {!loading && !error && (
        changes.length === 0 ? (
          <Card>
            <EmptyState
              icon={<CheckCheck size={22} />}
              title="No approved changes published"
              description="Only changes approved by an authorised reviewer appear in this official feed."
            />
          </Card>
        ) : (
          <div className={p.listStack}>
            {changes.map((change) => (
              <ChangeCard key={change.id} change={change} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
