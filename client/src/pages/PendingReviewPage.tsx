import { useCallback, useEffect, useState } from 'react';
import { Check, ClipboardCheck, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { ChangeRecord } from '../types';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Modal,
  PageHeader
} from '../components/ui';
import { ChangeCard } from '../components/ChangeCard';
import p from '../styles/pages.module.css';

export function PendingReviewPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { refreshNotifications } = useNotifications();
  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeChange, setActiveChange] = useState<ChangeRecord | null>(null);
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ changes: ChangeRecord[] }>('/changes/pending');
      setChanges(res.data.changes);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openDecisionModal = (change: ChangeRecord, nextDecision: 'APPROVED' | 'REJECTED') => {
    setActiveChange(change);
    setDecision(nextDecision);
    setComment('');
  };

  const submitDecision = async () => {
    if (!activeChange) return;
    if (comment.trim().length < 3) {
      showToast('Please enter a review comment (at least 3 characters).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ notificationsCreated: number }>(
        `/changes/${activeChange.id}/review`,
        { decision, comment: comment.trim() }
      );
      showToast(
        decision === 'APPROVED'
          ? `Change approved and published (${res.data.notificationsCreated} department alert${
              res.data.notificationsCreated === 1 ? '' : 's'
            } sent).`
          : 'Change rejected and archived in decision history.',
        'success'
      );
      setActiveChange(null);
      await load();
      await refreshNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const isReviewer = user?.role === 'REVIEWER';

  return (
    <div>
      <PageHeader
        title="Pending Review Queue"
        description={
          isReviewer
            ? 'Inspect AI-detected evidence and approve or reject each change with a comment.'
            : 'Read-only view of changes awaiting reviewer sign-off.'
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading && <LoadingState label="Loading pending changes..." />}

      {!loading && !error && (
        changes.length === 0 ? (
          <Card>
            <EmptyState
              icon={<ClipboardCheck size={22} />}
              title="All caught up"
              description="There are no pending changes awaiting review in your organisation."
            />
          </Card>
        ) : (
          <div className={p.listStack}>
            {changes.map((change) => (
              <ChangeCard
                key={change.id}
                change={change}
                actions={
                  isReviewer ? (
                    <>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => openDecisionModal(change, 'REJECTED')}
                      >
                        <X size={14} />
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => openDecisionModal(change, 'APPROVED')}
                      >
                        <Check size={14} />
                        Approve &amp; Publish
                      </Button>
                    </>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      Only authorised Reviewers can approve or reject changes.
                    </span>
                  )
                }
              />
            ))}
          </div>
        )
      )}

      <Modal
        open={Boolean(activeChange)}
        title={decision === 'APPROVED' ? 'Approve change' : 'Reject change'}
        description={
          activeChange
            ? `${activeChange.field}: "${activeChange.oldValue}" → "${activeChange.newValue}"`
            : undefined
        }
        onClose={() => !submitting && setActiveChange(null)}
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setActiveChange(null)}>
              Cancel
            </Button>
            <Button
              variant={decision === 'APPROVED' ? 'success' : 'danger'}
              loading={submitting}
              onClick={submitDecision}
            >
              {decision === 'APPROVED' ? 'Confirm Approval' : 'Confirm Rejection'}
            </Button>
          </>
        }
      >
        <div className={p.formStack}>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
            {decision === 'APPROVED'
              ? 'Approving will immediately publish this change to the official feed and send in-app alerts to affected departments.'
              : 'Rejecting records your decision in the audit trail and excludes this change from the official feed and department notifications.'}
          </p>
          <label className={p.field}>
            <span className={p.label}>Review comment (required)</span>
            <textarea
              className={p.textarea}
              required
              minLength={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                decision === 'APPROVED'
                  ? 'e.g. Verified against revised architectural brief. Marketing may update brochure.'
                  : 'e.g. Spec change not yet authorised by project director.'
              }
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
