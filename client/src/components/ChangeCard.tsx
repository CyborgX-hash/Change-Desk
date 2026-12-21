import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { ChangeRecord } from '../types';
import { formatDateTime, formatPercent } from '../utils/format';
import { Badge, DepartmentBadge, StatusBadge } from './ui';
import styles from './ChangeCard.module.css';

export function ChangeCard({
  change,
  actions,
  showEvidence = true
}: {
  change: ChangeRecord;
  actions?: ReactNode;
  showEvidence?: boolean;
}) {
  const oldEvidence = change.evidence.find((e) => e.side === 'OLD');
  const newEvidence = change.evidence.find((e) => e.side === 'NEW');

  return (
    <article className={styles.card}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.titleRow}>
            <h3 className={styles.field}>{change.field}</h3>
            <StatusBadge status={change.status} />
            <Badge tone={change.impactType === 'EXPLICIT' ? 'info' : 'neutral'}>
              <Sparkles size={11} />
              {change.impactType === 'EXPLICIT' ? 'Explicit impact' : 'AI-inferred'}
            </Badge>
            {change.flaggedForManualReview && (
              <Badge tone="warning">
                <AlertTriangle size={11} />
                Manual check
              </Badge>
            )}
          </div>
          <div className={styles.meta}>
            <Link to={`/projects/${change.project.id}`} className={styles.metaLink}>
              {change.project.name}
            </Link>
            <span>·</span>
            <Link to={`/documents/${change.document.id}`} className={styles.metaLink}>
              <FileText size={12} />
              {change.document.title}
            </Link>
            <span>·</span>
            <span className="mono">
              v{change.fromVersion.versionNumber} → v{change.toVersion.versionNumber}
            </span>
          </div>
        </div>

        <div className={styles.headerRight}>
          <span className={styles.confidenceLabel}>
            Confidence <strong>{formatPercent(change.confidence)}</strong>
          </span>
        </div>
      </header>

      {change.flagReason && (
        <div className={styles.flagBox}>
          <AlertTriangle size={14} />
          <span>{change.flagReason}</span>
        </div>
      )}

      <div className={styles.diffGrid}>
        <div className={`${styles.diffBox} ${styles.diffOld}`}>
          <span className={styles.diffTag}>Previous (v{change.fromVersion.versionNumber})</span>
          <div className={styles.diffValue}>{change.oldValue}</div>
          {showEvidence && oldEvidence && (
            <div className={styles.evidenceRow}>
              <span className={styles.quote}>“{oldEvidence.quote}”</span>
              <span
                className={
                  oldEvidence.verifiedInSource ? styles.verifiedOk : styles.verifiedWarn
                }
                title={
                  oldEvidence.verifiedInSource
                    ? 'Matched verbatim in source text'
                    : 'Not matched verbatim — verify manually'
                }
              >
                {oldEvidence.verifiedInSource ? (
                  <>
                    <ShieldCheck size={12} /> Verified
                  </>
                ) : (
                  <>
                    <AlertTriangle size={12} /> Unverified
                  </>
                )}
              </span>
            </div>
          )}
        </div>

        <div className={styles.arrowCol} aria-hidden="true">
          <ArrowRight size={16} />
        </div>

        <div className={`${styles.diffBox} ${styles.diffNew}`}>
          <span className={styles.diffTag}>Updated (v{change.toVersion.versionNumber})</span>
          <div className={styles.diffValue}>{change.newValue}</div>
          {showEvidence && newEvidence && (
            <div className={styles.evidenceRow}>
              <span className={styles.quote}>“{newEvidence.quote}”</span>
              <span
                className={
                  newEvidence.verifiedInSource ? styles.verifiedOk : styles.verifiedWarn
                }
                title={
                  newEvidence.verifiedInSource
                    ? 'Matched verbatim in source text'
                    : 'Not matched verbatim — verify manually'
                }
              >
                {newEvidence.verifiedInSource ? (
                  <>
                    <ShieldCheck size={12} /> Verified
                  </>
                ) : (
                  <>
                    <AlertTriangle size={12} /> Unverified
                  </>
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className={styles.footerGrid}>
        <div className={styles.actionBlock}>
          <span className={styles.subLabel}>Suggested action</span>
          <p className={styles.actionText}>{change.suggestedAction}</p>
        </div>
        <div className={styles.deptBlock}>
          <span className={styles.subLabel}>Affected departments</span>
          <div className={styles.deptList}>
            {change.affectedDepartments.map((d) => (
              <DepartmentBadge key={d} department={d} />
            ))}
          </div>
        </div>
      </div>

      {change.latestReviewComment && change.latestReviewedBy && (
        <div className={styles.reviewNote}>
          <CheckCircle2 size={14} className={styles.reviewNoteIcon} />
          <div>
            <strong>{change.latestReviewedBy.fullName}</strong>{' '}
            <span className={styles.reviewNoteMeta}>
              ({change.status.toLowerCase()} · {formatDateTime(change.latestReviewedAt)})
            </span>
            <p className={styles.reviewNoteText}>{change.latestReviewComment}</p>
          </div>
        </div>
      )}

      {actions && <div className={styles.actionsBar}>{actions}</div>}
    </article>
  );
}
