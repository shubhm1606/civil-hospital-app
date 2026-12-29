import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  pricingPolicySchema,
  smtpSettingsSchema,
  smtpTestSchema,
  type MailProvider,
  type SmtpSettingsDTO,
} from '@hospital/shared';
import { ApiClientError, apiRequest } from '../api/client';
import { Preloader } from '../components/Preloader';
import { useEmergency } from '../context/EmergencyContext';
import { useToast } from '../context/ToastContext';

type SettingsTab = 'pricing' | 'smtp';

const GMAIL_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var SECRET = "CHANGE_THIS_TO_YOUR_SECRET";
    if (data.secret !== SECRET) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Invalid secret" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    GmailApp.sendEmail(data.to, data.subject, data.text || "", {
      htmlBody: data.html || undefined,
      name: data.senderName || "Civil Hospital"
    });
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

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

  // SMTP / Direct Gmail (Apps Script) state
  const [smtpLoading, setSmtpLoading] = useState(false);
  const [smtpMeta, setSmtpMeta] = useState<{
    configured: boolean;
    hasPassword: boolean;
    hasGmailScriptSecret: boolean;
    source: 'database' | 'env' | 'none';
  }>({ configured: false, hasPassword: false, hasGmailScriptSecret: false, source: 'none' });
  const [mailProvider, setMailProvider] = useState<MailProvider>('gmail_script');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [gmailScriptUrl, setGmailScriptUrl] = useState('');
  const [gmailScriptSecret, setGmailScriptSecret] = useState('');
  const [showGmailScriptSecret, setShowGmailScriptSecret] = useState(false);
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
        setMailProvider(d.provider === 'gmail_script' ? 'gmail_script' : 'smtp');
        setSmtpHost(d.host);
        setSmtpPort(String(d.port || 587));
        setSmtpSecure(Boolean(d.secure));
        setSmtpUser(d.user);
        setGmailScriptUrl(d.gmailScriptUrl || '');
        setSmtpFrom(d.from);
        setAppLoginUrl(d.appLoginUrl);
        setSmtpPassword('');
        setGmailScriptSecret('');
        setSmtpMeta({
          configured: d.configured,
          hasPassword: d.hasPassword,
          hasGmailScriptSecret: Boolean(d.hasGmailScriptSecret),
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
      provider: mailProvider,
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      user: smtpUser,
      password: smtpPassword,
      gmailScriptUrl,
      gmailScriptSecret,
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
      toast.error('Please fix the highlighted email settings fields.');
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
      setMailProvider(res.data.provider);
      setGmailScriptUrl(res.data.gmailScriptUrl || '');
      setSmtpMeta({
        configured: res.data.configured,
        hasPassword: res.data.hasPassword,
        hasGmailScriptSecret: Boolean(res.data.hasGmailScriptSecret),
        source: res.data.source,
      });
      setSmtpPassword('');
      setGmailScriptSecret('');
      setSmtpErrors({});
      toast.success(res.message);
    } catch (err) {
      if (err instanceof ApiClientError && err.errors) {
        setSmtpErrors(err.errors);
      }
      toast.error((err as Error).message || 'Failed to save email settings');
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GMAIL_APPS_SCRIPT_TEMPLATE);
      toast.success('Google Apps Script copied! Paste it at script.google.com');
    } catch {
      toast.error('Copy failed — please select and copy the script manually.');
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
                    Email Delivery Configuration
                  </span>
                  <div className="d-flex align-items-center gap-2">
                    <span className="badge bg-white text-dark rounded-pill px-3">
                      {smtpMeta.configured
                        ? `Active • ${mailProvider === 'gmail_script' ? 'Direct Gmail' : 'SMTP'} (${smtpMeta.source === 'database' ? 'DB' : '.env'})`
                        : 'Not Configured'}
                    </span>
                    {mailProvider === 'smtp' && (
                      <button
                        type="button"
                        className="btn btn-light btn-sm fw-semibold rounded-pill px-3"
                        onClick={applyGmailPreset}
                      >
                        <i className="bi bi-google me-1 text-danger" />
                        Gmail Preset
                      </button>
                    )}
                  </div>
                </div>

                <form onSubmit={(e) => void handleSmtpSubmit(e)} noValidate>
                  <div className="card-body p-4">
                    <div className="alert alert-info py-2 px-3 small mb-4 d-flex align-items-start gap-2">
                      <i className="bi bi-shield-lock-fill mt-1 flex-shrink-0" />
                      <div>
                        Secrets are stored <strong>encrypted (AES-256-GCM)</strong> in the
                        database and never sent back to the browser. On <strong>Render Free</strong>,
                        use <strong>Direct Gmail (Apps Script • Port 443)</strong> because SMTP ports
                        25/465/587 are blocked on free cloud hosting.
                      </div>
                    </div>

                    {/* Email Provider Toggle */}
                    <div className="mb-4">
                      <label className="form-label fw-semibold d-block">Email Provider</label>
                      <div className="row g-2">
                        <div className="col-sm-6">
                          <button
                            type="button"
                            className={`btn w-100 text-start py-2 px-3 border rounded-3 ${
                              mailProvider === 'gmail_script'
                                ? 'btn-primary text-white border-primary shadow-sm'
                                : 'btn-light text-dark'
                            }`}
                            onClick={() => {
                              setMailProvider('gmail_script');
                              setSmtpErrors({});
                            }}
                          >
                            <div className="fw-bold small">
                              <i className="bi bi-google me-1" />
                              Direct Gmail (Apps Script)
                              <span
                                className={`badge ms-2 rounded-pill ${
                                  mailProvider === 'gmail_script'
                                    ? 'bg-white text-primary'
                                    : 'bg-success-subtle text-success'
                                }`}
                              >
                                Best for Render
                              </span>
                            </div>
                            <div className="small opacity-75">
                              100% your Gmail • Port 443 • 100 free/day
                            </div>
                          </button>
                        </div>
                        <div className="col-sm-6">
                          <button
                            type="button"
                            className={`btn w-100 text-start py-2 px-3 border rounded-3 ${
                              mailProvider === 'smtp'
                                ? 'btn-primary text-white border-primary shadow-sm'
                                : 'btn-light text-dark'
                            }`}
                            onClick={() => {
                              setMailProvider('smtp');
                              setSmtpErrors({});
                            }}
                          >
                            <div className="fw-bold small">
                              <i className="bi bi-hdd-network me-1" />
                              Standard SMTP (Gmail)
                            </div>
                            <div className="small opacity-75">
                              Best for Local PC / VPS (Ports 587 / 465)
                            </div>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="row g-3">
                      {mailProvider === 'gmail_script' ? (
                        <>
                          <div className="col-12">
                            <label htmlFor="gmail_script_url" className="form-label fw-semibold">
                              Google Apps Script Web App URL <span className="text-danger">*</span>
                            </label>
                            <input
                              id="gmail_script_url"
                              type="url"
                              className={`form-control ${smtpErrors.gmailScriptUrl ? 'is-invalid' : ''}`}
                              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                              value={gmailScriptUrl}
                              onChange={(e) => setGmailScriptUrl(e.target.value)}
                              required
                            />
                            {smtpErrors.gmailScriptUrl && (
                              <div className="invalid-feedback">{smtpErrors.gmailScriptUrl}</div>
                            )}
                          </div>

                          <div className="col-12">
                            <label htmlFor="gmail_script_secret" className="form-label fw-semibold">
                              Script Secret Key <span className="text-danger">*</span>
                            </label>
                            <div className="input-group">
                              <input
                                id="gmail_script_secret"
                                type={showGmailScriptSecret ? 'text' : 'password'}
                                className="form-control"
                                placeholder={
                                  smtpMeta.hasGmailScriptSecret
                                    ? '•••••••• (saved — leave blank to keep)'
                                    : 'Must match var SECRET inside your Apps Script'
                                }
                                value={gmailScriptSecret}
                                onChange={(e) => setGmailScriptSecret(e.target.value)}
                                autoComplete="new-password"
                              />
                              <button
                                type="button"
                                className="btn btn-outline-secondary"
                                aria-label={
                                  showGmailScriptSecret ? 'Hide script secret' : 'Show script secret'
                                }
                                onClick={() => setShowGmailScriptSecret((p) => !p)}
                              >
                                <i
                                  className={`bi ${showGmailScriptSecret ? 'bi-eye-slash' : 'bi-eye'}`}
                                />
                              </button>
                            </div>
                            <div className="form-text">
                              Same secret you put in <code>var SECRET = "..."</code> inside Google Apps Script.
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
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
                        </>
                      )}

                      <div className="col-md-6">
                        <label htmlFor="smtp_from" className="form-label fw-semibold">
                          From Name &amp; Email <span className="text-danger">*</span>
                        </label>
                        <input
                          id="smtp_from"
                          type="text"
                          className={`form-control ${smtpErrors.from ? 'is-invalid' : ''}`}
                          placeholder="Civil Hospital <your-hospital@gmail.com>"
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
                          placeholder="https://civil-hospital-app-seven.vercel.app"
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
                      {savingSmtp ? 'Saving...' : 'Save Email Settings'}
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
                  {mailProvider === 'gmail_script' ? (
                    <>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <h6 className="fw-bold text-dark mb-0">
                          <i className="bi bi-google text-danger me-1" />
                          Direct Gmail Setup (2 min)
                        </h6>
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm py-0 px-2"
                          onClick={() => void handleCopyScript()}
                        >
                          <i className="bi bi-clipboard me-1" />
                          Copy Script
                        </button>
                      </div>
                      <ol className="ps-3 mb-2 lh-lg">
                        <li>Open <strong>script.google.com</strong> → <strong>New project</strong>.</li>
                        <li>Replace default code with the copied script &amp; set your own <code>SECRET</code>.</li>
                        <li>Click <strong>Deploy → New deployment → Web app</strong>.</li>
                        <li>Set <em>Execute as</em>: <strong>Me</strong> &bull; <em>Who has access</em>: <strong>Anyone</strong>.</li>
                        <li>Authorize Gmail once, copy the <code>/exec</code> URL &amp; paste above!</li>
                      </ol>
                      <pre
                        className="bg-light border rounded-3 p-2 mb-0 text-dark"
                        style={{ fontSize: '0.68rem', maxHeight: 150, overflow: 'auto' }}
                      >
                        {GMAIL_APPS_SCRIPT_TEMPLATE}
                      </pre>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
