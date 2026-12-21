import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, MapPin, Plus } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ProjectSummary } from '../types';
import { formatDate } from '../utils/format';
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

export function ProjectsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ projects: ProjectSummary[] }>('/projects');
      setProjects(res.data.projects);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/projects', {
        name,
        code,
        location: location || undefined,
        description: description || undefined
      });
      showToast('Project created successfully', 'success');
      setCreateOpen(false);
      setName('');
      setCode('');
      setLocation('');
      setDescription('');
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const canCreate = user?.role === 'DESIGNER';

  return (
    <div>
      <PageHeader
        title="Projects"
        description={`Development projects isolated to ${user?.organisation.name}.`}
        actions={
          canCreate && (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={15} />
              New Project
            </Button>
          )
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading && <LoadingState label="Loading projects..." />}

      {!loading && !error && (
        <Card padding={false}>
          {projects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban size={22} />}
              title="No projects found"
              description="Create your first project to organize briefs and document revisions."
              action={
                canCreate && (
                  <Button variant="primary" onClick={() => setCreateOpen(true)}>
                    <Plus size={15} />
                    New Project
                  </Button>
                )
              }
            />
          ) : (
            <div className={p.tableWrap}>
              <table className={p.table}>
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Code</th>
                    <th>Status</th>
                    <th>Documents</th>
                    <th>Versions</th>
                    {user?.role !== 'MARKETING' && user?.role !== 'SALES' && <th>Pending</th>}
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((proj) => (
                    <tr key={proj.id}>
                      <td>
                        <Link to={`/projects/${proj.id}`} className={p.rowLink}>
                          {proj.name}
                        </Link>
                        {proj.location && (
                          <div className={p.rowSub} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <MapPin size={11} /> {proj.location}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="mono" style={{ fontSize: 12 }}>
                          {proj.code}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={proj.status} />
                      </td>
                      <td>{proj.documentCount}</td>
                      <td>{proj.versionCount}</td>
                      {user?.role !== 'MARKETING' && user?.role !== 'SALES' && (
                        <td>
                          {proj.pendingChangeCount > 0 ? (
                            <Badge tone="warning">{proj.pendingChangeCount} pending</Badge>
                          ) : (
                            <span style={{ color: 'var(--color-text-subtle)', fontSize: 12 }}>0</span>
                          )}
                        </td>
                      )}
                      <td>{formatDate(proj.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Modal
        open={createOpen}
        title="Create new project"
        description="Projects belong exclusively to your active organisation."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-project-form" loading={saving}>
              Create project
            </Button>
          </>
        }
      >
        <form id="create-project-form" className={p.formStack} onSubmit={handleCreate}>
          <label className={p.field}>
            <span className={p.label}>Project name</span>
            <input
              className={p.input}
              required
              minLength={2}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!code) {
                  setCode(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]+/g, '-')
                      .replace(/^-|-$/g, '')
                      .slice(0, 32)
                  );
                }
              }}
              placeholder="e.g. Oakridge Residences"
            />
          </label>
          <label className={p.field}>
            <span className={p.label}>Project code</span>
            <input
              className={`${p.input} mono`}
              required
              pattern="[A-Za-z0-9-]+"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. OAKRIDGE-RES"
            />
          </label>
          <label className={p.field}>
            <span className={p.label}>Location (optional)</span>
            <input
              className={p.input}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Northgate Precinct"
            />
          </label>
          <label className={p.field}>
            <span className={p.label}>Description (optional)</span>
            <textarea
              className={p.textarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of the development..."
            />
          </label>
        </form>
      </Modal>
    </div>
  );
}
