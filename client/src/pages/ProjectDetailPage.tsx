import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FilePlus2, FileText, MapPin } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ProjectDetail } from '../types';
import { formatCategory, formatDateTime } from '../utils/format';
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

export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [docModalOpen, setDocModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('PROJECT_BRIEF');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ project: ProjectDetail }>(`/projects/${projectId}`);
      setProject(res.data.project);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setSaving(true);
    try {
      await api.post(`/projects/${projectId}/documents`, {
        title,
        category,
        description: description || undefined
      });
      showToast('Document created. Upload Version 1 to begin tracking.', 'success');
      setDocModalOpen(false);
      setTitle('');
      setDescription('');
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const canCreateDoc = user?.role === 'DESIGNER';

  if (loading) return <LoadingState label="Loading project..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!project) return null;

  return (
    <div>
      <PageHeader
        breadcrumb={
          <>
            <Link to="/projects">Projects</Link>
            <span>/</span>
            <span className="mono">{project.code}</span>
          </>
        }
        title={project.name}
        description={project.description || 'Tracked development specification project.'}
        actions={
          <>
            <StatusBadge status={project.status} />
            {canCreateDoc && (
              <Button variant="primary" onClick={() => setDocModalOpen(true)}>
                <FilePlus2 size={15} />
                New Document
              </Button>
            )}
          </>
        }
      />

      <div className={p.kpiGrid}>
        <div className={p.kpiCard}>
          <span className={p.kpiTop}>Documents</span>
          <span className={p.kpiValue}>{project.documents.length}</span>
          <span className={p.kpiFoot}>
            {project.location ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={11} /> {project.location}
              </span>
            ) : (
              project.code
            )}
          </span>
        </div>
        <div className={p.kpiCard}>
          <span className={p.kpiTop}>Approved Changes</span>
          <span className={p.kpiValue}>{project.changeCounts.approved}</span>
          <span className={p.kpiFoot}>Officially current</span>
        </div>
        {user?.role !== 'MARKETING' && user?.role !== 'SALES' && (
          <>
            <div className={p.kpiCard}>
              <span className={p.kpiTop}>Pending Review</span>
              <span className={p.kpiValue}>{project.changeCounts.pending}</span>
              <span className={p.kpiFoot}>Awaiting reviewer</span>
            </div>
            <div className={p.kpiCard}>
              <span className={p.kpiTop}>Rejected</span>
              <span className={p.kpiValue}>{project.changeCounts.rejected}</span>
              <span className={p.kpiFoot}>Excluded from feed</span>
            </div>
          </>
        )}
      </div>

      <Card padding={false}>
        <div className={p.sectionHeader}>
          <h2 className={p.sectionTitle}>Project Documents</h2>
        </div>

        {project.documents.length === 0 ? (
          <EmptyState
            icon={<FileText size={22} />}
            title="No documents yet"
            description="Add a project brief or specification document to begin uploading versions."
            action={
              canCreateDoc && (
                <Button variant="primary" onClick={() => setDocModalOpen(true)}>
                  <FilePlus2 size={15} />
                  New Document
                </Button>
              )
            }
          />
        ) : (
          <div className={p.tableWrap}>
            <table className={p.table}>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Category</th>
                  <th>Latest Version</th>
                  <th>Comparisons</th>
                  <th>Last Updated</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {project.documents.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <Link to={`/documents/${doc.id}`} className={p.rowLink}>
                        {doc.title}
                      </Link>
                      {doc.description && <div className={p.rowSub}>{doc.description}</div>}
                    </td>
                    <td>
                      <Badge tone="neutral">{formatCategory(doc.category)}</Badge>
                    </td>
                    <td>
                      {doc.latestVersion ? (
                        <div>
                          <span className="mono" style={{ fontWeight: 600 }}>
                            v{doc.latestVersion.versionNumber}
                          </span>
                          <div className={p.rowSub}>{doc.latestVersion.originalFilename}</div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--color-text-subtle)', fontSize: 12 }}>
                          No versions uploaded
                        </span>
                      )}
                    </td>
                    <td>{doc.comparisonCount}</td>
                    <td>{formatDateTime(doc.updatedAt)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <Link to={`/documents/${doc.id}`}>
                        <Button size="sm" variant="secondary">
                          Open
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

      <Modal
        open={docModalOpen}
        title="Add document"
        description={`Create a versioned document inside ${project.name}.`}
        onClose={() => setDocModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDocModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-doc-form" loading={saving}>
              Create document
            </Button>
          </>
        }
      >
        <form id="create-doc-form" className={p.formStack} onSubmit={handleCreateDoc}>
          <label className={p.field}>
            <span className={p.label}>Document title</span>
            <input
              className={p.input}
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Exterior & Amenities Brief"
            />
          </label>
          <label className={p.field}>
            <span className={p.label}>Category</span>
            <select
              className={p.select}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="PROJECT_BRIEF">Project Brief</option>
              <option value="SPECIFICATION">Specification</option>
              <option value="MARKETING_BRIEF">Marketing Brief</option>
              <option value="AMENITIES_SHEET">Amenities Sheet</option>
            </select>
          </label>
          <label className={p.field}>
            <span className={p.label}>Description (optional)</span>
            <textarea
              className={p.textarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope of this document..."
            />
          </label>
        </form>
      </Modal>
    </div>
  );
}
