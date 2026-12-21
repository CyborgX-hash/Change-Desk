import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ClipboardCheck, RefreshCw } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ComparisonDetail } from '../types';
import { formatDateTime } from '../utils/format';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  StatusBadge
} from '../components/ui';
import { ChangeCard } from '../components/ChangeCard';
import p from '../styles/pages.module.css';

export function ComparisonDetailPage() {
  const { comparisonId } = useParams<{ comparisonId: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<ComparisonDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    if (!comparisonId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<ComparisonDetail>(`/comparisons/${comparisonId}`);
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [comparisonId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRetry = async () => {
    if (!data) return;
    setRetrying(true);
    try {
      const res = await api.post<{ comparison: { id: string } }>(
        `/documents/${data.comparison.document.id}/compare`,
        {
          fromVersionId: data.comparison.fromVersion.id,
          toVersionId: data.comparison.toVersion.id
        }
      );
      showToast('Comparison re-run completed.', 'success');
      navigate(`/comparisons/${res.data.comparison.id}`);
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setRetrying(false);
    }
  };

  if (loading) return <LoadingState label="Loading comparison results..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  const { comparison, changes } = data;
  const unchanged = Array.isArray(comparison.unchangedItems) ? comparison.unchangedItems : [];

  return (
    <div>
      <PageHeader
        breadcrumb={
          <>
            <Link to="/projects">Projects</Link>
            <span>/</span>
            <Link to={`/projects/${comparison.document.project.id}`}>
              {comparison.document.project.name}
            </Link>
            <span>/</span>
            <Link to={`/documents/${comparison.document.id}`}>{comparison.document.title}</Link>
            <span>/</span>
            <span>Comparison</span>
          </>
        }
        title={`Comparison: v${comparison.fromVersion.versionNumber} → v${comparison.toVersion.versionNumber}`}
        description={`Executed by ${comparison.initiatedBy.fullName} on ${formatDateTime(comparison.createdAt)}`}
        actions={
          <>
            <StatusBadge status={comparison.status} />
            {user?.role === 'DESIGNER' && comparison.status === 'FAILED' && (
              <Button variant="primary" loading={retrying} onClick={handleRetry}>
                <RefreshCw size={14} />
                Retry Comparison
              </Button>
            )}
            {user?.role === 'REVIEWER' && changes.some((c) => c.status === 'PENDING_REVIEW') && (
              <Link to="/review">
                <Button variant="primary">
                  <ClipboardCheck size={14} />
                  Open Pending Review
                </Button>
              </Link>
            )}
          </>
        }
      />

      <Card style={{ marginBottom: 16 }}>
        <div className={p.metaGrid}>
          <div className={p.metaCell}>
            <span className={p.metaLabel}>Provider &amp; Model</span>
            <span className={`${p.metaVal} mono`}>
              {comparison.provider} / {comparison.model}
            </span>
          </div>
          <div className={p.metaCell}>
            <span className={p.metaLabel}>Attempt</span>
            <span className={p.metaVal}>#{comparison.attemptCount}</span>
          </div>
          <div className={p.metaCell}>
            <span className={p.metaLabel}>Token Usage</span>
            <span className={`${p.metaVal} mono`}>
              {comparison.promptTokens !== null
                ? `${comparison.promptTokens} in / ${comparison.completionTokens ?? 0} out`
                : '—'}
            </span>
          </div>
          <div className={p.metaCell}>
            <span className={p.metaLabel}>Changes Detected</span>
            <span className={p.metaVal}>{changes.length}</span>
          </div>
        </div>
      </Card>

      {comparison.status === 'FAILED' && (
        <Card style={{ marginBottom: 16, borderColor: 'var(--color-danger-border)', background: 'var(--color-danger-bg)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: 'var(--color-danger)' }}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>AI comparison failed ({comparison.errorCode || 'ERROR'})</strong>
              <p style={{ fontSize: 'var(--text-sm)', marginTop: 4 }}>{comparison.errorMessage}</p>
            </div>
          </div>
        </Card>
      )}

      <div className={p.listStack}>
        {changes.length === 0 && comparison.status === 'COMPLETED' ? (
          <Card>
            <EmptyState
              icon={<CheckCircle2 size={22} />}
              title="No specification differences detected"
              description="Both versions appear substantively identical for the compared attributes."
            />
          </Card>
        ) : (
          changes.map((ch) => <ChangeCard key={ch.id} change={ch} />)
        )}

        {unchanged.length > 0 && (
          <Card>
            <h2 className={p.sectionTitle} style={{ marginBottom: 10 }}>
              Confirmed Unchanged Attributes
            </h2>
            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--color-text-secondary)', fontSize: 'var(--text-sm)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {unchanged.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
