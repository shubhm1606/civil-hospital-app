import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { useEmergency } from '../context/EmergencyContext';
import { useRealtime } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { EmergencyModal } from '../components/EmergencyModal';

function getInitials(name: string | undefined): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isAdmin, hasPermission, logout } = useAuth();
  const { branding } = useBranding();
  const { emergency, pricing, setShowPostLoginPrompt } = useEmergency();
  const { connected, onlineCount, onlineStaff } = useRealtime();
  const isEmergency = emergency === 'yes';
  const showSettingsMenu =
    isAdmin || hasPermission('opd_search') || hasPermission('opd_list') || hasPermission('ipd_list');
  const onlineTooltip =
    onlineStaff.length > 0
      ? onlineStaff
          .map((s) => (s.connections > 1 ? `${s.name} (${s.connections} tabs)` : s.name))
          .join(', ')
      : 'Connecting live sync...';
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const isSettingsActive =
    location.pathname.startsWith('/opd/search') ||
    location.pathname.startsWith('/opd/list') ||
    location.pathname.startsWith('/ipd/list') ||
    location.pathname.startsWith('/doctors') ||
    location.pathname.startsWith('/staff') ||
    location.pathname.startsWith('/audit-logs') ||
    location.pathname.startsWith('/settings');

  const [settingsOpen, setSettingsOpen] = useState(isSettingsActive);
  const [sidebarToggled, setSidebarToggled] = useState(false);

  useEffect(() => {
    if (isSettingsActive) setSettingsOpen(true);
  }, [isSettingsActive]);

  useEffect(() => {
    document.body.classList.toggle('toggle-sidebar', sidebarToggled);
    return () => {
      document.body.classList.remove('toggle-sidebar');
    };
  }, [sidebarToggled]);

  // Close mobile sidebar drawer after navigating
  useEffect(() => {
    if (window.innerWidth < 1200) {
      setSidebarToggled(false);
    }
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    toast.info('Signed out successfully');
    navigate('/login', { replace: true });
  };

  return (
    <div id="app">
      {/* ======= Modern Frosted Header ======= */}
      <header id="header" className="header fixed-top d-flex align-items-center">
        <div className="d-flex align-items-center gap-2">
          <Link to="/home" className="logo-modern d-flex align-items-center text-decoration-none me-1">
            <img src={branding.leftLogo || '/img/hospitalLogo.png'} alt={branding.brandTitle} />
            <div className="d-none d-lg-flex flex-column">
              <span className="brand-wordmark">{branding.brandTitle}</span>
              <span className="brand-subtext">{branding.englishDistrict || 'HMS'}</span>
            </div>
          </Link>
          <button
            type="button"
            className="btn btn-link p-0 border-0 sidebar-toggle-btn ms-1"
            aria-label="Toggle sidebar"
            onClick={() => setSidebarToggled((prev) => !prev)}
          >
            <i className="bi bi-list fs-3" />
          </button>
        </div>

        <nav className="header-nav ms-auto">
          <ul className="d-flex align-items-center gap-2 gap-md-3 mb-0 list-unstyled">
            <li className="nav-item d-none d-lg-block">
              <span
                className={`badge rounded-pill px-2 py-2 d-inline-flex align-items-center gap-2 ${
                  connected
                    ? 'bg-success-subtle text-success border border-success-subtle'
                    : 'bg-secondary-subtle text-secondary'
                }`}
                title={onlineTooltip}
                style={{ fontSize: '0.75rem', fontWeight: 600 }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: connected ? '#10b981' : '#94a3b8',
                    display: 'inline-block',
                  }}
                />
                {connected ? `${Math.max(1, onlineCount)} Live` : 'Syncing...'}
              </span>
            </li>

            <li className="nav-item d-none d-sm-block">
              <button
                type="button"
                className={`badge rounded-pill emergency-banner-pill px-3 py-2 ${
                  emergency === 'yes' ? 'emergency-mode' : 'general-mode'
                }`}
                onClick={() => setShowPostLoginPrompt(true)}
                title="Click to switch OPD working mode"
              >
                <span className="status-dot" aria-hidden="true" />
                {emergency === 'yes' ? 'Emergency OPD Working' : 'General OPD Working'}
              </button>
            </li>

            <li className="nav-item">
              <div className="user-profile-pill">
                <span className="user-avatar-chip" aria-hidden="true">
                  {getInitials(user?.name)}
                </span>
                <div className="d-none d-md-flex flex-column lh-sm">
                  <span className="fw-semibold text-dark small">{user?.name ?? 'Guest'}</span>
                  <span className="text-muted" style={{ fontSize: '0.68rem' }}>
                    {isAdmin ? 'Administrator' : 'OPD Operator'}
                  </span>
                </div>
              </div>
            </li>
          </ul>
        </nav>
      </header>

      {/* Mobile backdrop */}
      {sidebarToggled && (
        <div
          className="sidebar-backdrop d-xl-none"
          onClick={() => setSidebarToggled(false)}
          aria-hidden="true"
        />
      )}

      {/* ======= Modern Sidebar ======= */}
      <aside id="sidebar" className="sidebar" aria-label="Main navigation">
        <div className="sidebar-section-label">Clinical Menu</div>
        <ul className="sidebar-nav" id="sidebar-nav">
          {hasPermission('dashboard') && (
            <li className="nav-item">
              <NavLink to="/home" className={({ isActive }) => `nav-link ${isActive ? 'active' : 'collapsed'}`}>
                <i className="bi bi-grid-1x2" />
                <span>Dashboard</span>
              </NavLink>
            </li>
          )}

          {hasPermission('opd_new') && (
            <li className="nav-item">
              <NavLink
                to="/opd/new"
                className={({ isActive }) =>
                  `nav-link ${isActive || location.pathname.startsWith('/opd/reentry') ? 'active' : 'collapsed'}`
                }
              >
                <i className="bi bi-person-plus" />
                <span>OPD</span>
              </NavLink>
            </li>
          )}

          {hasPermission('ipd') && (
            <li className="nav-item">
              <NavLink to="/ipd" className={({ isActive }) => `nav-link ${isActive ? 'active' : 'collapsed'}`}>
                <i className="bi bi-hospital" />
                <span>IPD</span>
              </NavLink>
            </li>
          )}

          {hasPermission('report') && (
            <li className="nav-item">
              <NavLink to="/report" className={({ isActive }) => `nav-link ${isActive ? 'active' : 'collapsed'}`}>
                <i className="bi bi-bar-chart-line" />
                <span>Report</span>
              </NavLink>
            </li>
          )}

          {showSettingsMenu && (
            <>
              <li className="sidebar-section-label mt-2">Management</li>

              {/* Settings Dropdown */}
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link w-100 border-0 text-start ${
                    settingsOpen ? '' : 'collapsed'
                  } ${isSettingsActive ? 'active' : ''}`}
                  aria-expanded={settingsOpen}
                  onClick={() => setSettingsOpen((prev) => !prev)}
                >
                  <i className="bi bi-gear" />
                  <span>Settings</span>
                  <i
                    className="bi bi-chevron-down ms-auto"
                    style={{
                      transform: settingsOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.25s ease',
                      fontSize: '0.8rem',
                    }}
                  />
                </button>
                <ul id="settings-nav" className={`nav-content collapse ${settingsOpen ? 'show' : ''}`}>
                  {hasPermission('opd_search') && (
                    <li>
                      <NavLink to="/opd/search">
                        <i className="bi bi-search" />
                        <span>OPD SEARCH</span>
                      </NavLink>
                    </li>
                  )}
                  {hasPermission('opd_list') && (
                    <li>
                      <NavLink to="/opd/list">
                        <i className="bi bi-table" />
                        <span>LIST</span>
                      </NavLink>
                    </li>
                  )}
                  {hasPermission('ipd_list') && (
                    <li>
                      <NavLink to="/ipd/list">
                        <i className="bi bi-card-list" />
                        <span>IPD LIST</span>
                      </NavLink>
                    </li>
                  )}
                  {isAdmin && (
                    <>
                      <li>
                        <NavLink to="/doctors">
                          <i className="bi bi-person-badge" />
                          <span>Doctor</span>
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/staff">
                          <i className="bi bi-people" />
                          <span>Staff</span>
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/settings">
                          <i className="bi bi-sliders" />
                          <span>Settings</span>
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/audit-logs">
                          <i className="bi bi-shield-check" />
                          <span>Audit Logs &amp; Backup</span>
                        </NavLink>
                      </li>
                    </>
                  )}
                </ul>
              </li>
            </>
          )}

          <li className="nav-item mt-3 pt-2 border-top">
            <button
              type="button"
              className="nav-link collapsed sidebar-logout-btn w-100 border-0 text-start"
              onClick={() => void handleLogout()}
            >
              <i className="bi bi-box-arrow-right" />
              <span>Logout</span>
            </button>
          </li>
        </ul>
      </aside>

      {/* ======= Main Content with smooth route transition ======= */}
      <main id="main" className="main">
        {isEmergency && (
          <div className="emergency-top-strip mb-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div className="d-flex align-items-center gap-2">
              <span className="emergency-siren-icon" aria-hidden="true">
                <i className="bi bi-exclamation-triangle-fill" />
              </span>
              <div>
                <span className="fw-bold">Emergency OPD Mode Active</span>
                <span className="ms-2 small opacity-90">
                  Paid OPD Fee: ₹{pricing.opdEmergencyPaidAmount.toFixed(2)} &bull; All new entries tagged as Emergency
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-light text-danger fw-semibold rounded-pill px-3"
              onClick={() => setShowPostLoginPrompt(true)}
            >
              Switch Mode
            </button>
          </div>
        )}
        <div key={location.pathname} className="page-enter">
          {children}
        </div>
      </main>

      {/* ======= Footer ======= */}
      <footer id="footer" className="footer">
        <div className="copyright">
          &copy; {new Date().getFullYear()} <strong><span>Civil Hospital</span></strong>, Seoni Malwa. All Rights Reserved.
        </div>
      </footer>

      <EmergencyModal />
    </div>
  );
}
