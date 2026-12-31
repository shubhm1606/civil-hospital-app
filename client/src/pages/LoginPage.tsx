import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { HOSPITAL_INFO } from '@hospital/shared';
import { InlineLoader } from '../components/Preloader';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { useToast } from '../context/ToastContext';
import { getDefaultRouteForUser } from '../utils/routes';

export function LoginPage() {
  const { user, login } = useAuth();
  const { branding } = useBranding();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);

  if (user) {
    return <Navigate to={getDefaultRouteForUser(user)} replace />;
  }

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedInUser = await login({ email: email.trim(), password, remember });
      toast.success('Welcome back!');
      const fallback = getDefaultRouteForUser(loggedInUser);
      navigate(from && from !== '/login' ? from : fallback, { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Invalid credentials');
      setShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page-wrapper">
      <div className="login-orb login-orb-1" aria-hidden="true" />
      <div className="login-orb login-orb-2" aria-hidden="true" />
      <div className="login-orb login-orb-3" aria-hidden="true" />

      <div className="container login-container">
        <div className="row justify-content-center">
          <div className="col-md-8 col-lg-5 col-xl-4">
            {/* Hospital Branding Header */}
            <div className="text-center mb-3 page-enter">
              <div className="mb-2">
                <div className="text-white rounded-circle d-inline-flex align-items-center justify-content-center login-brand-circle">
                  <img
                    src={branding.leftLogo || '/img/hospitalLogo.png'}
                    alt={branding.brandTitle}
                    style={{ width: 54, height: 54, objectFit: 'contain' }}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              </div>
              <h2 className="fw-bold text-dark mb-1" style={{ letterSpacing: '-0.02em' }}>
                {branding.brandTitle}
              </h2>
              <p className="text-muted small mb-0 fw-medium">
                {HOSPITAL_INFO.portalTitle} &bull; {branding.englishDistrict}
              </p>
            </div>

            <div key={shakeKey} className={`card login-card ${error ? 'animate-shake' : ''}`}>
              <div className="login-card-header text-center">
                <h4 className="mb-1 fw-bold position-relative" style={{ zIndex: 1 }}>
                  <i className="bi bi-shield-lock me-2" />
                  Administrator Login
                </h4>
                <div className="small opacity-75 position-relative" style={{ zIndex: 1 }}>
                  OPD / IPD &amp; Hospital Management Portal
                </div>
              </div>

              <div className="card-body p-4">
                {error && (
                  <div
                    className="alert alert-danger rounded-3 py-2 d-flex align-items-center gap-2 animate-slide-down"
                    role="alert"
                  >
                    <i className="bi bi-exclamation-circle-fill flex-shrink-0" />
                    <span className="small fw-medium">{error}</span>
                  </div>
                )}

                <form onSubmit={(e) => void handleSubmit(e)}>
                  <div className="mb-3">
                    <label htmlFor="email" className="form-label fw-semibold text-dark">
                      <i className="bi bi-envelope me-2 text-primary" />
                      Email Address
                    </label>
                    <input
                      id="email"
                      type="email"
                      className="form-control form-control-lg"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@civilhospital.local"
                      required
                      autoComplete="email"
                      autoFocus
                    />
                  </div>

                  <div className="mb-3">
                    <label htmlFor="password" className="form-label fw-semibold text-dark">
                      <i className="bi bi-lock me-2 text-primary" />
                      Password
                    </label>
                    <div className="input-group">
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        className="form-control form-control-lg"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((prev) => !prev)}
                      >
                        <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                      </button>
                    </div>
                  </div>

                  <div className="mb-4 d-flex justify-content-between align-items-center">
                    <div className="form-check">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        id="remember"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                      />
                      <label className="form-check-label text-muted small" htmlFor="remember">
                        Remember Me
                      </label>
                    </div>
                    <span className="badge bg-success-subtle text-success rounded-pill px-2 py-1 small">
                      <i className="bi bi-shield-check me-1" />
                      Secure Session
                    </span>
                  </div>

                  <div className="d-grid">
                    <button
                      type="submit"
                      className="btn btn-primary btn-lg login-submit-btn fw-bold"
                      disabled={submitting}
                    >
                      {submitting ? (
                        <>
                          <InlineLoader />
                          Signing in...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-box-arrow-in-right me-2" />
                          Login to Dashboard
                        </>
                      )}
                    </button>
                  </div>
                </form>

                <div className="text-center mt-4">
                  <small className="text-muted">
                    <i className="bi bi-lock-fill text-success me-1" />
                    HttpOnly Protected Access &bull; Authorized Personnel Only
                  </small>
                </div>
              </div>
            </div>

            <div className="text-center mt-3 text-muted">
              <small>
                &copy; {new Date().getFullYear()} Civil Hospital Management System. All rights
                reserved.
              </small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
