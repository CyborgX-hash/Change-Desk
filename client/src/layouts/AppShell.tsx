import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckCheck,
  ClipboardCheck,
  FileDiff,
  FolderKanban,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { formatRelativeTime, formatRole } from '../utils/format';
import styles from './AppShell.module.css';

export function AppShell() {
  const { user, logout } = useAuth();
  const { unreadCount, recent, markAsRead, markAllAsRead } = useNotifications();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!user) return null;

  const isReviewerOrDesigner = user.role === 'DESIGNER' || user.role === 'REVIEWER';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `${styles.navItem} ${isActive ? styles.navItemActive : ''}`;

  const closeMobile = () => setSidebarOpen(false);

  return (
    <div className={styles.shell}>
      {sidebarOpen && (
        <div
          className={styles.mobileOverlay}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.brand}>
          <div className={styles.brandMark}>
            <FileDiff size={17} />
          </div>
          <div className={styles.brandText}>
            <span className={styles.brandName}>Change Desk</span>
            <span className={styles.brandTag}>Project Governance</span>
          </div>
          <button
            type="button"
            className={styles.mobileClose}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.orgCard}>
          <Building2 size={14} className={styles.orgIcon} />
          <div className={styles.orgMeta}>
            <span className={styles.orgName}>{user.organisation.name}</span>
            <span className={styles.orgSlug}>{user.organisation.slug}</span>
          </div>
        </div>

        <nav className={styles.nav} aria-label="Main navigation">
          <div className={styles.navGroup}>
            <span className={styles.navGroupLabel}>Workspace</span>
            <NavLink to="/" end className={navClass} onClick={closeMobile}>
              <LayoutDashboard size={16} />
              <span>Dashboard</span>
            </NavLink>
            <NavLink to="/projects" className={navClass} onClick={closeMobile}>
              <FolderKanban size={16} />
              <span>Projects</span>
            </NavLink>
          </div>

          <div className={styles.navGroup}>
            <span className={styles.navGroupLabel}>Change Control</span>
            {isReviewerOrDesigner && (
              <NavLink to="/review" className={navClass} onClick={closeMobile}>
                <ClipboardCheck size={16} />
                <span>Pending Review</span>
              </NavLink>
            )}
            <NavLink to="/approved" className={navClass} onClick={closeMobile}>
              <CheckCheck size={16} />
              <span>Approved Feed</span>
            </NavLink>
            {isReviewerOrDesigner && (
              <NavLink to="/history" className={navClass} onClick={closeMobile}>
                <History size={16} />
                <span>Rejected &amp; History</span>
              </NavLink>
            )}
          </div>

          <div className={styles.navGroup}>
            <span className={styles.navGroupLabel}>Organisation</span>
            <NavLink to="/notifications" className={navClass} onClick={closeMobile}>
              <Bell size={16} />
              <span>Notifications</span>
              {unreadCount > 0 && <span className={styles.navBadge}>{unreadCount}</span>}
            </NavLink>
            <NavLink to="/settings" className={navClass} onClick={closeMobile}>
              <Settings size={16} />
              <span>Settings</span>
            </NavLink>
          </div>
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userMini}>
            <div className={styles.avatar}>
              {user.fullName
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className={styles.userMiniMeta}>
              <span className={styles.userMiniName}>{user.fullName}</span>
              <span className={styles.userMiniRole}>{formatRole(user.role)}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.menuBtn}
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={19} />
            </button>
            <div className={styles.orgChip}>
              <Building2 size={13} />
              <span>{user.organisation.name}</span>
            </div>
            <span className={styles.roleChip}>{formatRole(user.role)}</span>
          </div>

          <div className={styles.topbarRight}>
            <div className={styles.dropdownWrap} ref={notifRef}>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
              >
                <Bell size={17} />
                {unreadCount > 0 && (
                  <span className={styles.notifDot}>{unreadCount > 9 ? '9+' : unreadCount}</span>
                )}
              </button>

              {notifOpen && (
                <div className={styles.dropdown}>
                  <div className={styles.dropdownHeader}>
                    <span className={styles.dropdownTitle}>Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className={styles.textAction}
                        onClick={() => markAllAsRead()}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className={styles.dropdownList}>
                    {recent.length === 0 ? (
                      <div className={styles.dropdownEmpty}>No notifications yet.</div>
                    ) : (
                      recent.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`${styles.notifRow} ${!item.isRead ? styles.notifUnread : ''}`}
                          onClick={async () => {
                            if (!item.isRead) await markAsRead(item.id);
                            setNotifOpen(false);
                            navigate('/notifications');
                          }}
                        >
                          <span className={styles.notifTitle}>{item.title}</span>
                          <span className={styles.notifTime}>
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                  <Link
                    to="/notifications"
                    className={styles.dropdownFooter}
                    onClick={() => setNotifOpen(false)}
                  >
                    Open notification centre
                  </Link>
                </div>
              )}
            </div>

            <div className={styles.dropdownWrap} ref={profileRef}>
              <button
                type="button"
                className={styles.profileBtn}
                onClick={() => setProfileOpen((o) => !o)}
              >
                <span className={styles.profileAvatar}>
                  {user.fullName
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <span className={styles.profileName}>{user.fullName}</span>
              </button>

              {profileOpen && (
                <div className={styles.profileMenu}>
                  <div className={styles.profileInfo}>
                    <span className={styles.profileInfoName}>{user.fullName}</span>
                    <span className={styles.profileInfoEmail}>{user.email}</span>
                    <span className={styles.profileInfoOrg}>
                      {user.organisation.name} · {formatRole(user.role)}
                    </span>
                  </div>
                  <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
                    <LogOut size={14} />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
