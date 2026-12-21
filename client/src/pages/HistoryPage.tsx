import { useCallback, useEffect, useState } from 'react';
import { History, XCircle } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { ChangeRecord, ReviewDecisionRecord } from '../types';
import { formatDateTime } from '../utils/format';
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  StatusBadge
} from '../components/ui';
import { ChangeCard } from '../components/ChangeCard';
import p from '../styles/pages.module.css';

export function HistoryPage() {
  const [tab, setTab] = useState<'decisions' | 'rejected'>('decisions');
  const [decisions, setDecisions] = useState<ReviewDecisionRecord[]>([]);
  const [rejected, setRejected] = useState<ChangeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [decRes, rejRes] = await Promise.all([
        api.get<{ decisions: ReviewDecisionRecord[] }>('/changes/decisions'),
        api.get<{ changes: ChangeRecord[] }>('/changes/rejected')
      ]);
      setDecisions(decRes.data.decisions);
      setRejected(rejRes.data.changes);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Rejected Changes & Decision History"
        description="Immutable audit log of all reviewer approvals and rejections."
      />

      <div className={p.tabBar}>
        <button
          type="button"
          className={`${p.tabBtn} ${tab === 'decisions' ? p.tabBtnActive : ''}`}
          onClick={() => setTab('decisions')}
        >
          Decision Audit Log ({decisions.length})
        </button>
        <button
          type="button"
          className={`${p.tabBtn} ${tab === 'rejected' ? p.tabBtnActive : ''}`}
          onClick={() => setTab('rejected')}
        >
          Rejected Changes ({rejected.length})
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading && <LoadingState label="Loading history..." />}

      {!loading && !error && tab === 'decisions' && (
        <Card padding={false}>
          {decisions.length === 0 ? (
            <EmptyState
              icon={<History size={22} />}
              title="No review decisions recorded yet"
              description="Approved and rejected decisions will appear here with reviewer timestamps and comments."
            />
          ) : (
            <div className={p.tableWrap}>
              <table className={p.table}>
                <thead>
                  <tr>
                    <th>Decision</th>
                    <th>Change</th>
                    <th>Project / Document</th>
                    <th>Reviewer</th>
                    <th>Comment</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {decisions.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <StatusBadge status={d.decision} />
                      </td>
                      <td>
                        <div className={p.rowPrimary}>{d.change?.field}</div>
                        <div className={p.rowSub}>
                          {d.change?.oldValue} → {d.change?.newValue}
                        </div>
                      </td>
                      <td>
                        <div className={p.rowPrimary}>{d.change?.project.name}</div>
                        <div className={p.rowSub}>{d.change?.document.title}</div>
                      </td>
                      <td>{d.reviewer.fullName}</td>
                      <td style={{ maxWidth: 280 }}>{d.comment}</td>
                      <td>{formatDateTime(d.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {!loading && !error && tab === 'rejected' && (
        rejected.length === 0 ? (
          <Card>
            <EmptyState
              icon={<XCircle size={22} />}
              title="No rejected changes"
              description="Changes declined during review are retained here for auditability."
            />
          </Card>
        ) : (
          <div className={p.listStack}>
            {rejected.map((ch) => (
              <ChangeCard key={ch.id} change={ch} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
