import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  FileDiff,
  ShieldCheck,
  GitCompare,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../api/client';
import { Button } from '../components/ui';
import styles from './LoginPage.module.css';

const DEMO_ACCOUNTS = [
  { org: 'Alpha', role: 'Designer', email: 'designer@alpha.demo', password: 'AlphaDesign#2026' },
  { org: 'Alpha', role: 'Reviewer', email: 'reviewer@alpha.demo', password: 'AlphaReview#2026' },
  { org: 'Alpha', role: 'Marketing', email: 'marketing@alpha.demo', password: 'AlphaMarket#2026' },
  { org: 'Alpha', role: 'Sales', email: 'sales@alpha.demo', password: 'AlphaSales#2026' },
  { org: 'Beta', role: 'Reviewer', email: 'reviewer@beta.demo', password: 'BetaReview#2026' }
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillCredentials = (acctEmail: string, acctPassword: string) => {
    setEmail(acctEmail);
    setPassword(acctPassword);
    setError(null);
  };

  return (
    <div className={styles.layout}>
      <section className={styles.brandPanel}>
        <div className={styles.brandHeader}>
          <div className={styles.brandMark}>
            <FileDiff size={20} />
          </div>
          <div>
            <div className={styles.brandName}>Project Change Desk</div>
            <div className={styles.brandSub}>Real-Estate Brief Governance</div>
          </div>
        </div>

        <div className={styles.brandCopy}>
          <h1 className={styles.headline}>
            Controlled specification changes across every development brief.
          </h1>
          <p className={styles.lead}>
            Track immutable document revisions, extract evidence-backed differences with xAI Grok,
            and publish only reviewer-approved updates to Marketing and Sales.
          </p>

          <ul className={styles.featureList}>
            <li>
              <ShieldCheck size={17} />
              <span>Strict backend-enforced organisation isolation</span>
            </li>
            <li>
              <GitCompare size={17} />
              <span>Structured AI comparisons with source-text verification</span>
            </li>
            <li>
              <CheckCircle2 size={17} />
              <span>Transactional approvals, audit history, and department alerts</span>
            </li>
          </ul>
        </div>

        <div className={styles.brandFoot}>
          <Lock size={13} />
          <span>HttpOnly session authentication · Role-based access control</span>
        </div>
      </section>

      <section className={styles.formPanel}>
        <div className={styles.formCard}>
          <h2 className={styles.formTitle}>Sign in to your workspace</h2>
          <p className={styles.formSubtitle}>
            Your organisation workspace is determined automatically from your account.
          </p>

          {error && (
            <div className={styles.errorBox} role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className={styles.form}>
            <label className={styles.field}>
              <span className={styles.label}>Work email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@organisation.demo"
                className={styles.input}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Password</span>
              <div className={styles.passwordWrap}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${styles.input} ${styles.passwordInput}`}
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <Button type="submit" variant="primary" loading={submitting} className={styles.submitBtn}>
              Sign in
            </Button>
          </form>

          <div className={styles.demoSection}>
            <div className={styles.demoTitle}>Demo Role Credentials</div>
            <p className={styles.demoHint}>
              Select any role below to fill its email and unique password.
            </p>
            <div className={styles.demoList}>
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  className={styles.demoRow}
                  onClick={() => fillCredentials(acct.email, acct.password)}
                >
                  <div className={styles.demoRowTop}>
                    <span className={styles.demoRole}>
                      {acct.org} · {acct.role}
                    </span>
                    <span className={styles.demoEmail}>{acct.email}</span>
                  </div>
                  <div className={styles.demoRowPass}>
                    <span className={styles.demoPassLabel}>Password:</span>{' '}
                    <span className={styles.demoPassValue}>{acct.password}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
