import { ChangeEvent, DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  Eye,
  FileText,
  GitCompare,
  History,
  RefreshCw,
  Trash2,
  Upload
} from 'lucide-react';
import { api, getApiErrorMessage, resolveApiUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DocumentDetail, DocumentVersion } from '../types';
import { formatCategory, formatDateTime, formatFileSize } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Modal,
  PageHeader,
  StatusBadge
} from '../components/ui';
import p from '../styles/pages.module.css';

export function DocumentDetailPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [fromVersionId, setFromVersionId] = useState('');
  const [toVersionId, setToVersionId] = useState('');
  const [previewVersion, setPreviewVersion] = useState<DocumentVersion | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentVersion | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openTextPreview = async (version: DocumentVersion) => {
    if (!documentId) return;
    if (version.extractedText) {
      setPreviewVersion(version);
      return;
    }
    setLoadingPreview(true);
    setPreviewVersion(version);
    try {
      const res = await api.get<{ version: DocumentVersion }>(
        `/documents/${documentId}/versions/${version.id}`
      );
      setPreviewVersion(res.data.version);
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
      setPreviewVersion(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleSignedDownload = async (versionId: string) => {
    if (!documentId) return;
    try {
      const res = await api.get<{ downloadUrl: string }>(
        `/documents/${documentId}/versions/${versionId}/download-url`
      );
      window.location.assign(resolveApiUrl(res.data.downloadUrl));
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleDeleteVersion = async () => {
    if (!documentId || !deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/documents/${documentId}/versions/${deleteTarget.id}`);
      showToast(`Deleted Version v${deleteTarget.versionNumber}.`, 'success');
      setDeleteTarget(null);
      setFromVersionId('');
      setToVersionId('');
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const load = useCallback(async () => {
    if (!documentId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ document: DocumentDetail }>(`/documents/${documentId}`);
      const loaded = res.data.document;
      setDoc(loaded);
      if (loaded.versions.length >= 2) {
        setToVersionId((prev) => prev || loaded.versions[0].id);
        setFromVersionId((prev) => prev || loaded.versions[1].id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    load();
  }, [load]);

  const uploadFile = async (file: File) => {
    if (!documentId) return;
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.txt', '.pdf'].includes(ext)) {
      showToast('Only .txt and text-based .pdf files are supported.', 'error');
      return;
    }
    if (file.size === 0) {
      showToast('The selected file is empty.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('File size exceeds the 5 MB limit.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const res = await api.post<{ version: DocumentVersion }>(
        `/documents/${documentId}/versions`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      showToast(`Uploaded Version ${res.data.version.versionNumber} successfully.`, 'success');
      // Reset version selectors so latest two are picked cleanly
      setFromVersionId('');
      setToVersionId('');
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  };

  const runCompare = async () => {
    if (!documentId) return;
    setComparing(true);
    setCompareError(null);
    try {
      const res = await api.post<{
        comparison: { id: string };
        changes: unknown[];
        skippedDuplicates: number;
      }>(`/documents/${documentId}/compare`, {
        fromVersionId: fromVersionId || undefined,
        toVersionId: toVersionId || undefined
      });
      showToast(
        `AI comparison completed (${res.data.changes.length} change${
          res.data.changes.length === 1 ? '' : 's'
        }${res.data.skippedDuplicates ? `, ${res.data.skippedDuplicates} existing` : ''}).`,
        'success'
      );
      navigate(`/comparisons/${res.data.comparison.id}`);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setCompareError(msg);
      showToast(msg, 'error');
      await load();
    } finally {
      setComparing(false);
    }
  };

  const isDesigner = user?.role === 'DESIGNER';

  if (loading) return <LoadingState label="Loading document history..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!doc) return null;

  return (
    <div>
      <PageHeader
        breadcrumb={
          <>
            <Link to="/projects">Projects</Link>
            <span>/</span>
            <Link to={`/projects/${doc.project.id}`}>{doc.project.name}</Link>
            <span>/</span>
            <span>Document</span>
          </>
        }
        title={doc.title}
        description={doc.description || 'Immutable document versions and AI change comparisons.'}
        actions={
          <>
            <Badge tone="neutral">{formatCategory(doc.category)}</Badge>
            <Badge tone="primary">
              <span className="mono">Latest: v{doc.currentVersionNumber}</span>
            </Badge>
          </>
        }
      />

      {isDesigner && (
        <div className={p.twoCol} style={{ marginBottom: 18 }}>
          <Card>
            <h2 className={p.sectionTitle} style={{ marginBottom: 8 }}>
              Upload Revised Version
            </h2>
            <p className={p.itemMeta} style={{ marginBottom: 12 }}>
              Accepted formats: <code>.txt</code> and text-based <code>.pdf</code> (max 5 MB).
              Previous versions are never overwritten.
            </p>
            <div
              className={`${p.dropzone} ${dragging ? p.dropzoneActive : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => !uploading && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
            >
              <Upload size={22} style={{ color: 'var(--color-primary)' }} />
              <span style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                {uploading
                  ? 'Validating and extracting text...'
                  : 'Click to browse or drop a .txt / .pdf file'}
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--color-text-subtle)' }}>
                Creates Version {doc.currentVersionNumber + 1} automatically
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.pdf,text/plain,application/pdf"
                onChange={onFileChange}
                className="sr-only"
              />
            </div>
          </Card>

          <Card>
            <h2 className={p.sectionTitle} style={{ marginBottom: 8 }}>
              Run AI Version Comparison
            </h2>
            <p className={p.itemMeta} style={{ marginBottom: 12 }}>
              Uses server-side xAI Grok to identify factual specification changes with verifiable
              source quotes. Results enter Pending Review — never auto-approved.
            </p>

            {compareError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '9px 12px',
                  borderRadius: 6,
                  background: 'var(--color-warning-bg)',
                  border: '1px solid var(--color-warning-border)',
                  color: 'var(--color-warning)',
                  fontSize: 12,
                  marginBottom: 12
                }}
              >
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{compareError}</span>
              </div>
            )}

            {doc.versions.length < 2 ? (
              <p className={p.itemMeta}>
                Upload at least 2 versions to compare changes between revisions.
              </p>
            ) : (
              <div className={p.formStack}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label className={p.field}>
                    <span className={p.label}>Previous version</span>
                    <select
                      className={p.select}
                      value={fromVersionId}
                      onChange={(e) => setFromVersionId(e.target.value)}
                    >
                      {doc.versions.map((v) => (
                        <option key={v.id} value={v.id}>
                          v{v.versionNumber} — {v.originalFilename}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={p.field}>
                    <span className={p.label}>New version</span>
                    <select
                      className={p.select}
                      value={toVersionId}
                      onChange={(e) => setToVersionId(e.target.value)}
                    >
                      {doc.versions.map((v) => (
                        <option key={v.id} value={v.id}>
                          v{v.versionNumber} — {v.originalFilename}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Button variant="primary" loading={comparing} onClick={runCompare}>
                  {compareError ? <RefreshCw size={14} /> : <GitCompare size={14} />}
                  {compareError ? 'Retry AI Comparison' : 'Compare Versions with Grok'}
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}

      <div className={p.listStack}>
        <Card padding={false}>
          <div className={p.sectionHeader}>
            <h2 className={p.sectionTitle} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <History size={16} />
              Version History ({doc.versions.length})
            </h2>
          </div>

          {doc.versions.length === 0 ? (
            <EmptyState
              icon={<FileText size={20} />}
              title="No versions uploaded yet"
              description="Upload Version 1 to establish the baseline specification for this document."
            />
          ) : (
            <div className={p.tableWrap}>
              <table className={p.table}>
                <thead>
                  <tr>
                    <th>Version</th>
                    <th>Filename</th>
                    <th>Size</th>
                    <th>SHA-256</th>
                    <th>Uploaded By</th>
                    <th>Uploaded At</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.versions.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <Badge tone={v.versionNumber === doc.currentVersionNumber ? 'primary' : 'neutral'}>
                          <span className="mono">v{v.versionNumber}</span>
                        </Badge>
                      </td>
                      <td className={p.rowPrimary}>{v.originalFilename}</td>
                      <td>{formatFileSize(v.fileSizeBytes)}</td>
                      <td>
                        <span className="mono" style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                          {v.sha256Hash.slice(0, 12)}…
                        </span>
                      </td>
                      <td>{v.uploadedBy.fullName}</td>
                      <td>{formatDateTime(v.createdAt)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openTextPreview(v)}
                          >
                            <Eye size={13} />
                            View text
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleSignedDownload(v.id)}
                          >
                            <Download size={13} />
                            Download
                          </Button>
                          {isDesigner && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(v)}
                              aria-label={`Delete version v${v.versionNumber}`}
                              title={`Delete version v${v.versionNumber}`}
                              style={{ color: 'var(--color-danger)' }}
                            >
                              <Trash2 size={14} />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card padding={false}>
          <div className={p.sectionHeader}>
            <h2 className={p.sectionTitle} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <GitCompare size={16} />
              AI Comparison Runs ({doc.comparisonRuns.length})
            </h2>
          </div>

          {doc.comparisonRuns.length === 0 ? (
            <EmptyState
              icon={<GitCompare size={20} />}
              title="No comparisons run yet"
              description="Once two versions exist, run an AI comparison to extract structured changes."
            />
          ) : (
            <div className={p.tableWrap}>
              <table className={p.table}>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Provider / Model</th>
                    <th>Attempt</th>
                    <th>Detected Changes</th>
                    <th>Details</th>
                    <th>Date</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {doc.comparisonRuns.map((run) => (
                    <tr key={run.id}>
                      <td>
                        <StatusBadge status={run.status} />
                      </td>
                      <td>
                        <span className="mono" style={{ fontSize: 12 }}>
                          {run.provider} / {run.model}
                        </span>
                      </td>
                      <td>#{run.attemptCount}</td>
                      <td>{run.changeCount}</td>
                      <td style={{ maxWidth: 280 }}>
                        {run.errorMessage ? (
                          <span style={{ color: 'var(--color-danger)', fontSize: 12 }}>
                            {run.errorMessage}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>
                            Completed cleanly
                          </span>
                        )}
                      </td>
                      <td>{formatDateTime(run.createdAt)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Link to={`/comparisons/${run.id}`}>
                          <Button size="sm" variant="secondary">
                            Inspect
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={Boolean(previewVersion)}
        title={
          previewVersion
            ? `Version ${previewVersion.versionNumber} — Extracted Text`
            : 'Document Preview'
        }
        description={previewVersion?.originalFilename}
        onClose={() => setPreviewVersion(null)}
        footer={
          <Button variant="secondary" onClick={() => setPreviewVersion(null)}>
            Close
          </Button>
        }
      >
        {previewVersion && (
          loadingPreview && !previewVersion.extractedText ? (
            <LoadingState label="Loading document text..." />
          ) : (
            <div className={p.textPreview}>{previewVersion.extractedText || ''}</div>
          )
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete Version v${deleteTarget.versionNumber}?` : 'Delete Version'}
        description={deleteTarget?.originalFilename}
        onClose={() => !deleting && setDeleteTarget(null)}
        footer={
          <>
            <Button variant="secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDeleteVersion}>
              Delete Version
            </Button>
          </>
        }
      >
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
          This permanently removes Version v{deleteTarget?.versionNumber} and any unapproved AI
          comparison runs referencing it. Versions with approved changes in the official feed
          cannot be deleted.
        </p>
      </Modal>
    </div>
  );
}
