import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  pricingPolicySchema,
  smtpSettingsSchema,
  smtpTestSchema,
  type SmtpSettingsDTO,
} from '@hospital/shared';
import { ApiClientError, apiRequest } from '../api/client';
import { Preloader } from '../components/Preloader';
import { useEmergency } from '../context/EmergencyContext';
import { useToast } from '../context/ToastContext';

type SettingsTab = 'pricing' | 'smtp';

export function SettingsPage() {
  const { emergency, pricing, refreshEmergency, setEmergencyMode, updatePricing } = useEmergency();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: SettingsTab = searchParams.get('tab') === 'smtp' ? 'smtp' : 'pricing';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Pricing & OPD mode state
  const [mode, setMode] = useState<'yes' | 'no'>(emergency);
  const [generalAmt, setGeneralAmt] = useState(String(pricing.opdGeneralPaidAmount));
  const [emergencyAmt, setEmergencyAmt] = useState(String(pricing.opdEmergencyPaidAmount));
  const [ipdAmt, setIpdAmt] = useState(String(pricing.ipdPaidAmount));
  const [savingMode, setSavingMode] = useState(false);
  const [savingPrice, setSavingPrice] = useState(false);

  // SMTP state
  const [smtpLoading, setSmtpLoading] = useState(false);
  const [smtpMeta, setSmtpMeta] = useState<{
    configured: boolean;
    hasPassword: boolean;
    source: 'database' | 'env' | 'none';
  }>({ configured: false, hasPassword: false, source: 'none' });
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [smtpFrom, setSmtpFrom] = useState('Civil Hospital <no-reply@civilhospital.local>');
  const [appLoginUrl, setAppLoginUrl] = useState('');
  const [smtpErrors, setSmtpErrors] = useState<Record<string, string>>({});
  const [savingSmtp, setSavingSmtp] = useState(false);

  // Test email state
  const [testEmail, setTestEmail] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'smtp' || param === 'pricing') {
      setActiveTab(param);
    }
  }, [searchParams]);

  useEffect(() => {
    void refreshEmergency().then((data) => {
      setMode(data.emergency);
      setGeneralAmt(String(data.pricing.opdGeneralPaidAmount));
      setEmergencyAmt(String(data.pricing.opdEmergencyPaidAmount));
      setIpdAmt(String(data.pricing.ipdPaidAmount));
    });
  }, [refreshEmergency]);

  useEffect(() => {
    let active = true;
    setSmtpLoading(true);
    apiRequest<{ status: true; data: SmtpSettingsDTO }>('/settings/smtp')
      .then((res) => {
        if (!active) return;
        const d = res.data;
        setSmtpHost(d.host);
        setSmtpPort(String(d.port || 587));
        setSmtpSecure(Boolean(d.secure));
        setSmtpUser(d.user);
        setSmtpFrom(d.from);
        setAppLoginUrl(d.appLoginUrl);
        setSmtpPassword('');
        setSmtpMeta({
          configured: d.configured,
          hasPassword: d.hasPassword,
          source: d.source,
        });
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setSmtpLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const switchTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'smtp' ? { tab: 'smtp' } : {});
  };

  const handleModeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingMode(true);
    try {
      await setEmergencyMode(mode);
      toast.success(
        mode === 'yes' ? 'Switched to Emergency OPD Working' : 'Switched to General OPD Working'
      );
    } catch (err) {
      toast.error((err as Error).message || 'Failed to update OPD mode');
    } finally {
      setSavingMode(false);
    }
  };

  const handlePricingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = pricingPolicySchema.safeParse({
      opdGeneralPaidAmount: generalAmt,
      opdEmergencyPaidAmount: emergencyAmt,
      ipdPaidAmount: ipdAmt,
    });
    if (!parsed.success) {
      toast.error('Please enter valid non-negative amounts.');
      return;
    }

    setSavingPrice(true);
    try {
      await updatePricing(parsed.data);
      toast.success('Pricing policy updated successfully');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to update pricing policy');
    } finally {
      setSavingPrice(false);
    }
  };

  const applyGmailPreset = () => {
    setSmtpHost('smtp.gmail.com');
    setSmtpPort('587');
    setSmtpSecure(false);
    if (smtpUser) {
      setSmtpFrom(`Civil Hospital <${smtpUser}>`);
    }
    toast.info('Gmail preset filled. Enter your Gmail & 16-character App Password.');
  };

  const handleSmtpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = smtpSettingsSchema.safeParse({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      user: smtpUser,
      password: smtpPassword,
      from: smtpFrom,
      appLoginUrl,
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setSmtpErrors(fieldErrors);
      toast.error('Please fix the highlighted SMTP fields.');
      return;
    }

    setSavingSmtp(true);
    try {
      const res = await apiRequest<{ status: true; message: string; data: SmtpSettingsDTO }>(
        '/settings/smtp',
        {
          method: 'PUT',
          body: JSON.stringify(parsed.data),
        }
      );
      setSmtpMeta({
        configured: res.data.configured,
        hasPassword: res.data.hasPassword,
        source: res.data.source,
      });
      setSmtpPassword('');
      setSmtpErrors({});
      toast.success(res.message);
    } catch (err) {
      if (err instanceof ApiClientError && err.errors) {
        setSmtpErrors(err.errors);
      }
      toast.error((err as Error).message || 'Failed to save SMTP settings');
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleSendTestMail = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = smtpTestSchema.safeParse({ toEmail: testEmail });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Enter a valid email address');
      return;
    }

    setSendingTest(true);
    try {
      const res = await apiRequest<{ status: true; message: string }>('/settings/smtp/test', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      toast.success(res.message);
    } catch (err) {
      toast.error((err as Error).message || 'Test email failed');
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <>
      <Preloader
        visible={savingMode || savingPrice || savingSmtp || sendingTest || smtpLoading}
        label={
          sendingTest
            ? 'Sending test email...'
            : savingSmtp
              ? 'Saving SMTP settings...'
              : savingPrice
                ? 'Saving pricing...'
                : savingMode
                  ? 'Updating OPD mode...'
                  : 'Loading settings...'
        }
      />

      <div className="pagetitle d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1>Settings</h1>
          <nav>
            <ol className="breadcrumb">
              <li className="breadcrumb-item">
                <Link to="/home">Home</Link>
              </li>
              <li className="breadcrumb-item active">Settings</li>
            </ol>
          </nav>
        </div>
      </div>

      {/* Modern Segmented Tabs */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body p-2">
          <div className="nav nav-pills gap-2 flex-wrap" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pricing'}
              className={`nav-link rounded-3 px-4 py-2 fw-semibold ${
                activeTab === 'pricing' ? 'active' : 'text-dark'
              }`}
              onClick={() => switchTab('pricing')}
            >
              <i className="bi bi-sliders me-2" />
              OPD Mode &amp; Pricing
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'smtp'}
              className={`nav-link rounded-3 px-4 py-2 fw-semibold d-inline-flex align-items-center gap-2 ${
                activeTab === 'smtp' ? 'active' : 'text-dark'
              }`}
              onClick={() => switchTab('smtp')}
            >
              <i className="bi bi-envelope-at" />
              <span>Email (SMTP) Settings</span>
              <span
                className={`badge rounded-pill ${
                  smtpMeta.configured
                    ? 'bg-success text-white'
                    : 'bg-warning text-dark'
                }`}
                style={{ fontSize: '0.68rem' }}
              >
                {smtpMeta.configured ? 'Ready' : 'Setup'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'pricing' ? (
        <section className="section dashboard page-enter">
          <div className="row g-4">
            <div className="col-lg-6">
              <div className="card shadow-sm border-0 h-100 overflow-hidden">
                <div className="card-header card-modern-header py-3 px-4 fw-bold">
                  <i className="bi bi-broadcast me-2" />
                  Active OPD Working Mode
                </div>
                <form onSubmit={(e) => void handleModeSubmit(e)}>
                  <div className="card-body p-4">
                    <p className="text-muted small mb-3">
                      Controls the default tag and server-verified PAID fee for new OPD registrations.
                    </p>
                    <div className="d-flex flex-column gap-2">
                      <label
                        htmlFor="modeGeneral"
                        className={`emergency-option-card d-flex align-items-center gap-3 mb-0 ${
                          mode === 'no' ? 'selected-general' : ''
                        }`}
                      >
                        <input
                          className="form-check-input mt-0"
                          type="radio"
                          id="modeGeneral"
                          name="opdMode"
                          value="no"
                          checked={mode === 'no'}
                          onChange={() => setMode('no')}
                        />
                        <span className="fw-semibold">
                          General OPD Working (₹{pricing.opdGeneralPaidAmount})
                        </span>
                      </label>
                      <label
                        htmlFor="modeEmergency"
                        className={`emergency-option-card d-flex align-items-center gap-3 mb-0 ${
                          mode === 'yes' ? 'selected-emergency' : ''
                        }`}
                      >
                        <input
                          className="form-check-input mt-0"
                          type="radio"
                          id="modeEmergency"
                          name="opdMode"
                          value="yes"
                          checked={mode === 'yes'}
                          onChange={() => setMode('yes')}
                        />
                        <span className="fw-semibold text-danger">
                          Emergency OPD Working (₹{pricing.opdEmergencyPaidAmount})
                        </span>
                      </label>
                    </div>
                  </div>
                  <div className="card-footer bg-white">
                    <button type="submit" className="btn btn-primary" disabled={savingMode}>
                      {savingMode ? 'Saving...' : 'Update Mode'}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="card shadow-sm border-0 h-100 overflow-hidden">
                <div className="card-header card-modern-header py-3 px-4 fw-bold">
                  <i className="bi bi-currency-rupee me-2" />
                  Hospital Pricing Policy
                </div>
                <form onSubmit={(e) => void handlePricingSubmit(e)}>
                  <div className="card-body p-4">
                    <div className="mb-3">
                      <label htmlFor="generalAmt" className="form-label fw-semibold">
                        General OPD PAID Amount (₹)
                      </label>
                      <input
                        id="generalAmt"
                        type="number"
                        min={0}
                        step="1"
                        className="form-control"
                        value={generalAmt}
                        onChange={(e) => setGeneralAmt(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label htmlFor="emergencyAmt" className="form-label fw-semibold">
                        Emergency OPD PAID Amount (₹)
                      </label>
                      <input
                        id="emergencyAmt"
                        type="number"
                        min={0}
                        step="1"
                        className="form-control"
                        value={emergencyAmt}
                        onChange={(e) => setEmergencyAmt(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-0">
                      <label htmlFor="ipdAmt" className="form-label fw-semibold">
                        IPD PAID Amount (₹)
                      </label>
                      <input
                        id="ipdAmt"
                        type="number"
                        min={0}
                        step="1"
                        className="form-control"
                        value={ipdAmt}
                        onChange={(e) => setIpdAmt(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="card-footer bg-white">
                    <button type="submit" className="btn btn-success" disabled={savingPrice}>
                      {savingPrice ? 'Saving...' : 'Save Pricing Policy'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="section dashboard page-enter">
          <div className="row g-4">
            <div className="col-lg-8">
              <div className="card shadow-sm border-0 overflow-hidden">
                <div className="card-header card-modern-header py-3 px-4 d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <span className="fw-bold">
                    <i className="bi bi-envelope-gear me-2" />
                    SMTP Mail Server Configuration
                  </span>
                  <div className="d-flex align-items-center gap-2">
                    <span className="badge bg-white text-dark rounded-pill px-3">
                      {smtpMeta.configured
                        ? `Active (${smtpMeta.source === 'database' ? 'Saved in DB' : '.env'})`
                        : 'Not Configured'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-light btn-sm fw-semibold rounded-pill px-3"
                      onClick={applyGmailPreset}
                    >
                      <i className="bi bi-google me-1 text-danger" />
                      Gmail Preset
                    </button>
                  </div>
                </div>

                <form onSubmit={(e) => void handleSmtpSubmit(e)} noValidate>
                  <div className="card-body p-4">
                    <div className="alert alert-info py-2 px-3 small mb-4 d-flex align-items-start gap-2">
                      <i className="bi bi-shield-lock-fill mt-1 flex-shrink-0" />
                      <div>
                        Your SMTP password is stored <strong>encrypted (AES-256-GCM)</strong> in the
                        database and never sent back to the browser. Changes take effect immediately
                        without restarting the server.
                      </div>
                    </div>

                    <div className="row g-3">
                      <div className="col-md-6">
                        <label htmlFor="smtp_host" className="form-label fw-semibold">
                          SMTP Host <span className="text-danger">*</span>
                        </label>
                        <input
                          id="smtp_host"
                          type="text"
                          className={`form-control ${smtpErrors.host ? 'is-invalid' : ''}`}
                          placeholder="smtp.gmail.com"
                          value={smtpHost}
                          onChange={(e) => setSmtpHost(e.target.value)}
                          required
                        />
                        {smtpErrors.host && (
                          <div className="invalid-feedback">{smtpErrors.host}</div>
                        )}
                      </div>

                      <div className="col-md-3">
                        <label htmlFor="smtp_port" className="form-label fw-semibold">
                          Port <span className="text-danger">*</span>
                        </label>
                        <input
                          id="smtp_port"
                          type="number"
                          min={1}
                          max={65535}
                          className={`form-control ${smtpErrors.port ? 'is-invalid' : ''}`}
                          placeholder="587"
                          value={smtpPort}
                          onChange={(e) => setSmtpPort(e.target.value)}
                          required
                        />
                        {smtpErrors.port && (
                          <div className="invalid-feedback">{smtpErrors.port}</div>
                        )}
                      </div>

                      <div className="col-md-3">
                        <label htmlFor="smtp_encryption" className="form-label fw-semibold">
                          Encryption
                        </label>
                        <select
                          id="smtp_encryption"
                          className="form-select"
                          value={smtpSecure ? 'ssl' : 'tls'}
                          onChange={(e) => {
                            const isSsl = e.target.value === 'ssl';
                            setSmtpSecure(isSsl);
                            if (isSsl && smtpPort === '587') setSmtpPort('465');
                            if (!isSsl && smtpPort === '465') setSmtpPort('587');
                          }}
                        >
                          <option value="tls">TLS (587)</option>
                          <option value="ssl">SSL (465)</option>
                        </select>
                      </div>

                      <div className="col-md-6">
                        <label htmlFor="smtp_user" className="form-label fw-semibold">
                          SMTP Username / Email <span className="text-danger">*</span>
                        </label>
                        <input
                          id="smtp_user"
                          type="text"
                          className={`form-control ${smtpErrors.user ? 'is-invalid' : ''}`}
                          placeholder="your-hospital@gmail.com"
                          value={smtpUser}
                          onChange={(e) => setSmtpUser(e.target.value)}
                          required
                        />
                        {smtpErrors.user && (
                          <div className="invalid-feedback">{smtpErrors.user}</div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <label htmlFor="smtp_password" className="form-label fw-semibold">
                          SMTP Password / App Password
                        </label>
                        <div className="input-group">
                          <input
                            id="smtp_password"
                            type={showSmtpPassword ? 'text' : 'password'}
                            className="form-control"
                            placeholder={
                              smtpMeta.hasPassword
                                ? '•••••••• (saved — leave blank to keep)'
                                : 'Enter 16-char Gmail App Password'
                            }
                            value={smtpPassword}
                            onChange={(e) => setSmtpPassword(e.target.value)}
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            aria-label={showSmtpPassword ? 'Hide SMTP password' : 'Show SMTP password'}
                            onClick={() => setShowSmtpPassword((p) => !p)}
                          >
                            <i className={`bi ${showSmtpPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                          </button>
                        </div>
                      </div>

                      <div className="col-md-6">
                        <label htmlFor="smtp_from" className="form-label fw-semibold">
                          From Name &amp; Email <span className="text-danger">*</span>
                        </label>
                        <input
                          id="smtp_from"
                          type="text"
                          className={`form-control ${smtpErrors.from ? 'is-invalid' : ''}`}
                          placeholder='Civil Hospital <your-hospital@gmail.com>'
                          value={smtpFrom}
                          onChange={(e) => setSmtpFrom(e.target.value)}
                          required
                        />
                        {smtpErrors.from && (
                          <div className="invalid-feedback">{smtpErrors.from}</div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <label htmlFor="app_login_url" className="form-label fw-semibold">
                          Login Portal URL <small className="text-muted">(for email link)</small>
                        </label>
                        <input
                          id="app_login_url"
                          type="url"
                          className={`form-control ${smtpErrors.appLoginUrl ? 'is-invalid' : ''}`}
                          placeholder="http://192.168.1.10:4000"
                          value={appLoginUrl}
                          onChange={(e) => setAppLoginUrl(e.target.value)}
                        />
                        {smtpErrors.appLoginUrl && (
                          <div className="invalid-feedback">{smtpErrors.appLoginUrl}</div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="card-footer bg-white d-flex justify-content-end gap-2">
                    <button type="submit" className="btn btn-primary px-4" disabled={savingSmtp}>
                      <i className="bi bi-check2-circle me-1" />
                      {savingSmtp ? 'Saving...' : 'Save SMTP Settings'}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="col-lg-4">
              <div className="card shadow-sm border-0 overflow-hidden mb-4">
                <div className="card-header card-modern-header py-3 px-4 fw-bold">
                  <i className="bi bi-send-check me-2" />
                  Send Test Email
                </div>
                <form onSubmit={(e) => void handleSendTestMail(e)}>
                  <div className="card-body p-4">
                    <p className="small text-muted mb-3">
                      Save your SMTP settings first, then send a test email to confirm delivery.
                    </p>
                    <label htmlFor="test_email" className="form-label fw-semibold">
                      Recipient Email
                    </label>
                    <input
                      id="test_email"
                      type="email"
                      className="form-control mb-3"
                      placeholder="admin@gmail.com"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      required
                    />
                    <button
                      type="submit"
                      className="btn btn-success w-100"
                      disabled={sendingTest || !smtpMeta.configured}
                    >
                      <i className="bi bi-send me-1" />
                      {sendingTest ? 'Sending...' : 'Send Test Mail'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="card shadow-sm border-0">
                <div className="card-body p-4 small text-muted">
                  <h6 className="fw-bold text-dark mb-2">
                    <i className="bi bi-lightbulb text-warning me-1" />
                    Gmail Quick Setup
                  </h6>
                  <ol className="ps-3 mb-0 lh-lg">
                    <li>Click <strong>Gmail Preset</strong> button.</li>
                    <li>Enable 2-Step Verification on your Google Account.</li>
                    <li>Create a 16-character <strong>App Password</strong>.</li>
                    <li>Paste your Gmail &amp; App Password above and click Save.</li>
                    <li>Click <strong>Send Test Mail</strong> to verify!</li>
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
