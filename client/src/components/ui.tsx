import { ReactNode, ButtonHTMLAttributes, CSSProperties } from 'react';
import { Loader2, X } from 'lucide-react';
import styles from './ui.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
  size?: 'sm' | 'md';
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`${styles.btn} ${styles[`btn_${variant}`]} ${styles[`btn_${size}`]} ${className}`}
      {...props}
    >
      {loading && <Loader2 size={14} className="spin" />}
      {children}
    </button>
  );
}

type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export function Badge({
  tone = 'neutral',
  children,
  className = ''
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return <span className={`${styles.badge} ${styles[`badge_${tone}`]} ${className}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'APPROVED':
    case 'COMPLETED':
    case 'ACTIVE':
      return <Badge tone="success">{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
    case 'PENDING_REVIEW':
      return <Badge tone="warning">Pending Review</Badge>;
    case 'PENDING':
      return <Badge tone="info">Running</Badge>;
    case 'REJECTED':
    case 'FAILED':
      return <Badge tone="danger">{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
    default:
      return <Badge tone="neutral">{status}</Badge>;
  }
}

export function DepartmentBadge({ department }: { department: 'MARKETING' | 'SALES' }) {
  return (
    <Badge tone={department === 'MARKETING' ? 'primary' : 'info'}>
      {department === 'MARKETING' ? 'Marketing' : 'Sales'}
    </Badge>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}) {
  return (
    <div className={styles.pageHeader}>
      <div className={styles.pageHeaderText}>
        {breadcrumb && <div className={styles.breadcrumb}>{breadcrumb}</div>}
        <h1 className={styles.pageTitle}>{title}</h1>
        {description && <p className={styles.pageDescription}>{description}</p>}
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </div>
  );
}

export function Card({
  children,
  className = '',
  padding = true,
  style
}: {
  children: ReactNode;
  className?: string;
  padding?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      className={`${styles.card} ${padding ? styles.cardPadded : ''} ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className={styles.stateBox}>
      <Loader2 size={20} className={`spin ${styles.stateSpinner}`} />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className={styles.errorBanner} role="alert">
      <span>{message}</span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyIcon}>{icon}</div>
      <h3 className={styles.emptyTitle}>{title}</h3>
      <p className={styles.emptyDescription}>{description}</p>
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modalPanel}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="modal-title" className={styles.modalTitle}>
              {title}
            </h2>
            {description && <p className={styles.modalDescription}>{description}</p>}
          </div>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <div className={styles.modalBody}>{children}</div>
        {footer && <div className={styles.modalFooter}>{footer}</div>}
      </div>
    </div>
  );
}
