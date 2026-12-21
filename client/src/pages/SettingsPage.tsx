import { useCallback, useEffect, useState } from 'react';
import { Building2, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { SettingsResponse } from '../types';
import { formatDate, formatRole } from '../utils/format';
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingState,
  PageHeader
} from '../components/ui';
import p from '../styles/pages.module.css';

export function SettingsPage() {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<SettingsResponse>('/settings');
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

  if (loading) return <LoadingState label="Loading organisation settings..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div>
      <PageHeader
        title="Organisation Settings"
        description="Tenant isolation metadata, active member roles, and server-side integration status."
      />

      <div className={p.listStack}>
        <Card>
          <h2 className={p.sectionTitle} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 14 }}>
            <Building2 size={16} />
            Organisation Identity
          </h2>
          <div className={p.metaGrid}>
            <div className={p.metaCell}>
              <span className={p.metaLabel}>Organisation Name</span>
              <span className={p.metaVal}>{data.organisation.name}</span>
            </div>
            <div className={p.metaCell}>
              <span className={p.metaLabel}>Tenant Slug</span>
              <span className={`${p.metaVal} mono`}>{data.organisation.slug}</span>
            </div>
            <div className={p.metaCell}>
              <span className={p.metaLabel}>Isolation Mode</span>
              <span className={p.metaVal} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <ShieldCheck size={14} style={{ color: 'var(--color-success)' }} />
                Server-enforced multi-tenant
              </span>
            </div>
            <div className={p.metaCell}>
              <span className={p.metaLabel}>Onboarded</span>
              <span className={p.metaVal}>{formatDate(data.organisation.createdAt)}</span>
            </div>
          </div>
          {data.organisation.description && (
            <p style={{ marginTop: 12, fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
              {data.organisation.description}
            </p>
          )}
        </Card>

        <div className={p.twoCol}>
          <Card>
            <h2 className={p.sectionTitle} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
              <Sparkles size={16} />
              AI Comparison Provider
            </h2>
            <div className={p.metaGrid}>
              <div className={p.metaCell}>
                <span className={p.metaLabel}>Provider</span>
                <span className={p.metaVal}>{data.aiConfiguration.provider}</span>
              </div>
              <div className={p.metaCell}>
                <span className={p.metaLabel}>Status</span>
                <div>
                  <Badge tone={data.aiConfiguration.configured ? 'success' : 'warning'}>
                    {data.aiConfiguration.configured ? 'API Key Configured' : 'Not Configured'}
                  </Badge>
                </div>
              </div>
              <div className={p.metaCell}>
                <span className={p.metaLabel}>Model</span>
                <span className={`${p.metaVal} mono`}>{data.aiConfiguration.model}</span>
              </div>
              <div className={p.metaCell}>
                <span className={p.metaLabel}>Endpoint Host</span>
                <span className={`${p.metaVal} mono`}>{data.aiConfiguration.endpointHost}</span>
              </div>
            </div>
            <p style={{ marginTop: 12, fontSize: 12, color: 'var(--color-text-muted)' }}>
              API credentials remain exclusively on the backend server and are never exposed to the browser.
            </p>
          </Card>

          <Card>
            <h2 className={p.sectionTitle} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
              <Upload size={16} />
              Upload Policy
            </h2>
            <div className={p.metaGrid}>
              <div className={p.metaCell}>
                <span className={p.metaLabel}>Allowed Formats</span>
                <span className={p.metaVal}>{data.uploadPolicy.allowedFormats.join(', ')}</span>
              </div>
              <div className={p.metaCell}>
                <span className={p.metaLabel}>Max File Size</span>
                <span className={p.metaVal}>{data.uploadPolicy.maxFileSizeMb} MB</span>
              </div>
            </div>
            <p style={{ marginTop: 12, fontSize: 12, color: 'var(--color-text-muted)' }}>
              Files undergo extension, MIME, and magic-byte validation with UUID server-side storage keys.
            </p>
          </Card>
        </div>

        <Card padding={false}>
          <div className={p.sectionHeader}>
            <h2 className={p.sectionTitle}>Organisation Members ({data.members.length})</h2>
          </div>
          <div className={p.tableWrap}>
            <table className={p.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.id}>
                    <td className={p.rowPrimary}>{m.fullName}</td>
                    <td>
                      <span className="mono" style={{ fontSize: 12 }}>
                        {m.email}
                      </span>
                    </td>
                    <td>
                      <Badge tone="primary">{formatRole(m.role)}</Badge>
                    </td>
                    <td>
                      <Badge tone={m.isActive ? 'success' : 'neutral'}>
                        {m.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td>{formatDate(m.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
