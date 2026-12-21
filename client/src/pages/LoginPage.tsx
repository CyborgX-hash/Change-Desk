import { FormEvent, useEffect, useState } from 'react';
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
import { api, getApiErrorMessage } from '../api/client';
import { OrganisationSummary, Role } from '../types';
import { Button } from '../components/ui';
import styles from './LoginPage.module.css';

const DEMO_ACCOUNTS = [
  { org: 'Alpha', role: 'Designer', email: 'designer@alpha.demo', password: 'AlphaDesign#2026' },
  { org: 'Alpha', role: 'Reviewer', email: 'reviewer@alpha.demo', password: 'AlphaReview#2026' },
  { org: 'Alpha', role: 'Marketing', email: 'marketing@alpha.demo', password: 'AlphaMarket#2026' },
  { org: 'Alpha', role: 'Sales', email: 'sales@alpha.demo', password: 'AlphaSales#2026' },
  { org: 'Beta', role: 'Reviewer', email: 'reviewer@beta.demo', password: 'BetaReview#2026' }
];

const ROLE_OPTIONS: Array<{ value: Role; label: string; hint: string }> = [
  { value: 'DESIGNER', label: 'Designer', hint: 'Upload project briefs, manage versions & run AI comparisons' },
  { value: 'REVIEWER', label: 'Reviewer', hint: 'Inspect evidence & approve or reject pending changes' },
  { value: 'MARKETING', label: 'Marketing', hint: 'View approved Marketing changes & alerts' },
  { value: 'SALES', label: 'Sales', hint: 'View approved Sales changes & alerts' }
];

export function LoginPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('DESIGNER');
  const [organisationSlug, setOrganisationSlug] = useState('org-alpha');
  const [organisations, setOrganisations] = useState<OrganisationSummary[]>([
    { id: 'alpha', name: 'Organisation Alpha', slug: 'org-alpha' },
    { id: 'beta', name: 'Organisation Beta', slug: 'org-beta' }
  ]);

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ organisations: OrganisationSummary[] }>('/auth/organisations')
      .then((res) => {
        if (res.data.organisations.length > 0) {
          setOrganisations(res.data.organisations);
          setOrganisationSlug((prev) =>
            res.data.organisations.some((o) => o.slug === prev)
              ? prev
              : res.data.organisations[0].slug
          );
        }
      })
      .catch(() => {});
  }, []);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await login(email.trim(), password);
      } else {
        await register({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          role,
          organisationSlug
        });
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          mode === 'signin' ? 'Invalid email or password' : 'Unable to create account'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fillCredentials = (acctEmail: string, acctPassword: string) => {
    setMode('signin');
    setEmail(acctEmail);
    setPassword(acctPassword);
    setError(null);
  };

  const selectedRoleHint = ROLE_OPTIONS.find((r) => r.value === role)?.hint;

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
          <div className={styles.modeTabs} role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`${styles.modeTab} ${mode === 'signin' ? styles.modeTabActive : ''}`}
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`${styles.modeTab} ${mode === 'signup' ? styles.modeTabActive : ''}`}
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
            >
              Create account
            </button>
          </div>

          <h2 className={styles.formTitle}>
            {mode === 'signin' ? 'Sign in to your workspace' : 'Create your workspace account'}
          </h2>
          <p className={styles.formSubtitle}>
            {mode === 'signin'
              ? 'Your organisation workspace is determined automatically from your account.'
              : 'Choose your organisation and role to register a new account.'}
          </p>

          {error && (
            <div className={styles.errorBox} role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className={styles.form}>
            {mode === 'signup' && (
              <>
                <label className={styles.field}>
                  <span className={styles.label}>Full name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Jordan Patel"
                    className={styles.input}
                  />
                </label>

                <div className={styles.twoColFields}>
                  <label className={styles.field}>
                    <span className={styles.label}>Organisation</span>
                    <select
                      className={styles.input}
                      value={organisationSlug}
                      onChange={(e) => setOrganisationSlug(e.target.value)}
                    >
                      {organisations.map((org) => (
                        <option key={org.slug} value={org.slug}>
                          {org.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={styles.field}>
                    <span className={styles.label}>Role</span>
                    <select
                      className={styles.input}
                      value={role}
                      onChange={(e) => setRole(e.target.value as Role)}
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {selectedRoleHint && <p className={styles.roleHint}>{selectedRoleHint}</p>}
              </>
            )}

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
                  minLength={mode === 'signup' ? 8 : 1}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'signin' ? 'Enter your password' : 'Minimum 8 characters'
                  }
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
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
          </form>

          <div className={styles.demoSection}>
            <div className={styles.demoToggleRow}>
              <span className={styles.demoToggleLabel}>Access using demo credentials</span>
              <button
                type="button"
                role="switch"
                aria-checked={showDemoAccounts}
                aria-label="Access using demo credentials"
                className={`${styles.toggleSwitch} ${showDemoAccounts ? styles.toggleSwitchOn : ''}`}
                onClick={() => setShowDemoAccounts((prev) => !prev)}
              >
                <span className={styles.toggleThumb} />
              </button>
            </div>

            {showDemoAccounts && (
              <div className={styles.demoListWrap}>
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
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
