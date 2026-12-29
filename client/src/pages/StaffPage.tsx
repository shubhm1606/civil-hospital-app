import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ALL_PERMISSION_KEYS,
  APP_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  staffCreateSchema,
  staffUpdateSchema,
  type AppPermission,
  type StaffDTO,
} from '@hospital/shared';
import { ApiClientError, apiRequest } from '../api/client';
import { ModalPortal } from '../components/ModalPortal';
import { Preloader } from '../components/Preloader';
import { useAuth } from '../context/AuthContext';
import { useRealtimeEvent } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';

interface StaffFormState {
  name: string;
  email: string;
  role: 'user' | 'admin';
  permissions: AppPermission[];
  password: string;
  sendEmail: boolean;
}

const EMPTY_STAFF: StaffFormState = {
  name: '',
  email: '',
  role: 'user',
  permissions: [...DEFAULT_STAFF_PERMISSIONS],
  password: '',
  sendEmail: true,
};

function generateClientPassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export function StaffPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [staffList, setStaffList] = useState<StaffDTO[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [editStaff, setEditStaff] = useState<StaffDTO | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState<StaffFormState>(EMPTY_STAFF);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Shown once after creating/resetting a staff account if email couldn't be sent
  const [manualCreds, setManualCreds] = useState<{
    name: string;
    email: string;
    password: string;
    reason?: string;
  } | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        status: true;
        smtpConfigured: boolean;
        data: StaffDTO[];
      }>('/staff');
      setStaffList(res.data);
      setSmtpConfigured(res.smtpConfigured);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load staff list');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const handleStaffRealtime = useCallback(() => {
    void loadStaff();
  }, [loadStaff]);

  useRealtimeEvent(['staff:changed'], handleStaffRealtime);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q)
    );
  }, [staffList, search]);

  const openAdd = () => {
    setForm({
      ...EMPTY_STAFF,
      permissions: [...DEFAULT_STAFF_PERMISSIONS],
      password: generateClientPassword(10),
    });
    setShowPassword(true);
    setErrors({});
    setAddOpen(true);
  };

  const openEdit = (member: StaffDTO) => {
    setEditStaff(member);
    setForm({
      name: member.name,
      email: member.email,
      role: member.role,
      permissions:
        member.role === 'admin'
          ? [...ALL_PERMISSION_KEYS]
          : [...(member.permissions ?? DEFAULT_STAFF_PERMISSIONS)],
      password: '',
      sendEmail: true,
    });
    setShowPassword(false);
    setErrors({});
  };

  const togglePermission = (key: AppPermission) => {
    setForm((prev) => {
      const exists = prev.permissions.includes(key);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== key)
          : [...prev.permissions, key],
      };
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const schema = editStaff ? staffUpdateSchema : staffCreateSchema;
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    try {
      if (editStaff) {
        const res = await apiRequest<{
          status: true;
          message: string;
          emailSent: boolean;
          emailMessage?: string;
          temporaryPassword?: string;
        }>(`/staff/${editStaff.id}`, {
          method: 'PUT',
          body: JSON.stringify(parsed.data),
        });
        toast.success(res.message);
        if (parsed.data.password && parsed.data.sendEmail && !res.emailSent) {
          toast.warning(res.emailMessage || 'Email was not sent. Share credentials manually.');
          setManualCreds({
            name: parsed.data.name,
            email: parsed.data.email,
            password: res.temporaryPassword || parsed.data.password,
            reason: res.emailMessage,
          });
        }
        setEditStaff(null);
      } else {
        const res = await apiRequest<{
          status: true;
          message: string;
          emailSent: boolean;
          emailMessage?: string;
          temporaryPassword?: string;
        }>('/staff', {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        });
        if (res.emailSent) {
          toast.success(res.message);
        } else {
          toast.success('Staff added successfully!');
          if (parsed.data.sendEmail) {
            toast.warning(res.emailMessage || 'Email could not be sent — SMTP not configured.');
          }
          if (res.temporaryPassword) {
            setManualCreds({
              name: parsed.data.name,
              email: parsed.data.email,
              password: res.temporaryPassword,
              reason: res.emailMessage,
            });
          }
        }
        setAddOpen(false);
      }
      await loadStaff();
    } catch (err) {
      if (err instanceof ApiClientError && err.errors) {
        setErrors(err.errors);
      }
      toast.error((err as Error).message || 'Failed to save staff account');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (member: StaffDTO) => {
    if (!window.confirm(`Remove staff account "${member.name}" (${member.email})?`)) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ status: true; message: string }>(`/staff/${member.id}`, {
        method: 'DELETE',
      });
      toast.success(res.message);
      await loadStaff();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete staff account');
    } finally {
      setSaving(false);
    }
  };

  const copyManualCreds = async () => {
    if (!manualCreds) return;
    const text = `Civil Hospital Login Credentials\nName: ${manualCreds.name}\nStaff ID (Email): ${manualCreds.email}\nPassword: ${manualCreds.password}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Credentials copied to clipboard');
    } catch {
      toast.error('Copy failed');
    }
  };

  const modalOpen = addOpen || Boolean(editStaff);

  return (
    <>
      <Preloader visible={loading || saving} label={saving ? 'Saving staff...' : 'Loading staff...'} />

      <div className="pagetitle d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1>Staff Management</h1>
          <nav>
            <ol className="breadcrumb">
              <li className="breadcrumb-item">
                <Link to="/home">Home</Link>
              </li>
              <li className="breadcrumb-item active">Staff</li>
            </ol>
          </nav>
        </div>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          <i className="bi bi-person-plus-fill me-1" />
          Add Staff
        </button>
      </div>

      {!smtpConfigured && (
        <div className="alert alert-warning d-flex align-items-start justify-content-between flex-wrap gap-2 rounded-3 mb-3">
          <div className="d-flex align-items-start gap-2">
            <i className="bi bi-envelope-exclamation fs-5 mt-1 flex-shrink-0" />
            <div className="small">
              <strong>Email (SMTP) is not configured yet.</strong> You can still add/update/remove
              staff, and credentials will be shown once to share manually.
            </div>
          </div>
          <Link to="/settings?tab=smtp" className="btn btn-warning btn-sm fw-semibold text-nowrap">
            <i className="bi bi-gear me-1" />
            Configure SMTP
          </Link>
        </div>
      )}

      <section className="section dashboard">
        <div className="card shadow-sm border-0">
          <div className="card-body p-3 p-md-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div className="small text-muted">
                Showing <strong>{filtered.length}</strong> staff account
                {filtered.length === 1 ? '' : 's'}
              </div>
              <input
                type="search"
                className="form-control form-control-sm"
                style={{ maxWidth: 260 }}
                placeholder="Search name, email, or role..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="table-responsive">
              <table className="table table-bordered table-hover text-center align-middle table-modern mb-0">
                <thead>
                  <tr>
                    <th style={{ width: 65 }}>S.No</th>
                    <th className="text-start">Staff Name</th>
                    <th className="text-start">Email (Staff ID)</th>
                    <th>Role</th>
                    <th>Tab Permissions</th>
                    <th>Created</th>
                    <th style={{ width: 170 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-muted py-4">
                        No staff accounts found
                      </td>
                    </tr>
                  ) : (
                    filtered.map((member, idx) => {
                      const isSelf = currentUser?.id === member.id;
                      const permCount = member.permissions?.length ?? 0;
                      return (
                        <tr key={member.id}>
                          <td>{idx + 1}</td>
                          <td className="text-start fw-semibold">
                            {member.name}
                            {isSelf && (
                              <span className="badge bg-info-subtle text-info ms-2 rounded-pill">
                                You
                              </span>
                            )}
                          </td>
                          <td className="text-start">{member.email}</td>
                          <td>
                            {member.role === 'admin' ? (
                              <span className="badge bg-primary rounded-pill px-3">Admin</span>
                            ) : (
                              <span className="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3">
                                Staff
                              </span>
                            )}
                          </td>
                          <td>
                            {member.role === 'admin' ? (
                              <span className="badge bg-primary-subtle text-primary rounded-pill px-2">
                                Full Access
                              </span>
                            ) : (
                              <span
                                className="badge bg-light text-dark border rounded-pill px-2"
                                title={
                                  member.permissions
                                    ?.map(
                                      (k) =>
                                        APP_PERMISSIONS.find((p) => p.key === k)?.label ?? k
                                    )
                                    .join(', ') || 'No tabs allowed'
                                }
                              >
                                <i className="bi bi-shield-check me-1 text-success" />
                                {permCount} / {ALL_PERMISSION_KEYS.length} Tabs
                              </span>
                            )}
                          </td>
                          <td className="small text-muted text-nowrap">
                            {member.createdAt ? member.createdAt.slice(0, 10) : '—'}
                          </td>
                          <td>
                            <div className="d-inline-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-warning btn-sm"
                                onClick={() => openEdit(member)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={isSelf}
                                title={
                                  isSelf ? 'Cannot delete your own active account' : 'Remove staff'
                                }
                                onClick={() => void handleDelete(member)}
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Add / Edit Staff Modal */}
      {modalOpen && (
        <ModalPortal>
        <div
          className="modal-backdrop-custom"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!saving) {
              setAddOpen(false);
              setEditStaff(null);
            }
          }}
        >
          <div
            className="modal-dialog-custom card shadow-lg border-0"
            style={{ maxWidth: 740 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-modern-header d-flex justify-content-between align-items-center px-4 py-3">
              <h5 className="mb-0 fw-bold text-white">
                <i className={`bi ${editStaff ? 'bi-pencil-square' : 'bi-person-plus'} me-2`} />
                {editStaff ? 'Update Staff Account' : 'Add New Staff'}
              </h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Close"
                onClick={() => {
                  setAddOpen(false);
                  setEditStaff(null);
                }}
              />
            </div>
            <form onSubmit={(e) => void handleSave(e)} noValidate>
              <div className="card-body p-3 p-md-4">
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label htmlFor="staff_name" className="form-label fw-semibold">
                      Staff Name <span className="text-danger">*</span>
                    </label>
                    <input
                      id="staff_name"
                      type="text"
                      className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="e.g. Rahul Verma"
                      required
                    />
                    {errors.name && <div className="invalid-feedback">{errors.name}</div>}
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="staff_email" className="form-label fw-semibold">
                      Email Address (Staff ID) <span className="text-danger">*</span>
                    </label>
                    <input
                      id="staff_email"
                      type="email"
                      className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="staff@example.com"
                      required
                    />
                    {errors.email && <div className="invalid-feedback">{errors.email}</div>}
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="staff_role" className="form-label fw-semibold">
                      Role <span className="text-danger">*</span>
                    </label>
                    <select
                      id="staff_role"
                      className="form-select"
                      value={form.role}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, role: e.target.value as 'user' | 'admin' }))
                      }
                      disabled={Boolean(editStaff && currentUser?.id === editStaff.id)}
                    >
                      <option value="user">Staff (OPD / IPD Operator)</option>
                      <option value="admin">Administrator (Full Access)</option>
                    </select>
                  </div>

                  <div className="col-md-6">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <label htmlFor="staff_password" className="form-label fw-semibold mb-0">
                        {editStaff ? 'New Password (optional)' : 'Password'}
                      </label>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none"
                        onClick={() => {
                          setForm((p) => ({ ...p, password: generateClientPassword(10) }));
                          setShowPassword(true);
                        }}
                      >
                        <i className="bi bi-magic me-1" />
                        Generate
                      </button>
                    </div>
                    <div className="input-group">
                      <input
                        id="staff_password"
                        type={showPassword ? 'text' : 'password'}
                        className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                        value={form.password}
                        onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                        placeholder={
                          editStaff
                            ? 'Leave blank to keep existing password'
                            : 'Leave blank to auto-generate'
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                      </button>
                    </div>
                    {errors.password && (
                      <div className="text-danger small mt-1">{errors.password}</div>
                    )}
                  </div>
                </div>

                {/* Tab Permissions Checklist */}
                <div className="mb-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <label className="form-label fw-semibold mb-0">
                      <i className="bi bi-shield-lock me-1 text-primary" />
                      Allowed Tabs / Permissions
                    </label>
                    {form.role === 'user' && (
                      <div className="d-flex gap-3">
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                          onClick={() =>
                            setForm((p) => ({ ...p, permissions: [...ALL_PERMISSION_KEYS] }))
                          }
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-danger text-decoration-none fw-semibold"
                          onClick={() => setForm((p) => ({ ...p, permissions: [] }))}
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {form.role === 'admin' ? (
                    <div className="small text-muted bg-light rounded-3 border p-2 px-3">
                      <i className="bi bi-info-circle me-1 text-primary" />
                      Administrators automatically have full access to all tabs including Doctor,
                      Staff, and Settings.
                    </div>
                  ) : (
                    <div className="row g-2 bg-light rounded-3 border p-2">
                      {APP_PERMISSIONS.map((perm) => {
                        const checked = form.permissions.includes(perm.key);
                        return (
                          <div key={perm.key} className="col-sm-6 col-md-4">
                            <label
                              htmlFor={`perm_${perm.key}`}
                              className={`d-flex align-items-start gap-2 p-2 rounded-2 border bg-white h-100 ${
                                checked ? 'border-primary shadow-sm' : 'border-light-subtle'
                              }`}
                              style={{ cursor: 'pointer' }}
                            >
                              <input
                                id={`perm_${perm.key}`}
                                type="checkbox"
                                className="form-check-input mt-1 flex-shrink-0"
                                checked={checked}
                                onChange={() => togglePermission(perm.key)}
                              />
                              <div className="lh-sm">
                                <div className="small fw-semibold text-dark">{perm.label}</div>
                                <div className="text-muted" style={{ fontSize: '0.68rem' }}>
                                  {perm.description}
                                </div>
                              </div>
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="form-check mb-0">
                  <input
                    id="staff_send_email"
                    type="checkbox"
                    className="form-check-input"
                    checked={form.sendEmail}
                    onChange={(e) => setForm((p) => ({ ...p, sendEmail: e.target.checked }))}
                  />
                  <label htmlFor="staff_send_email" className="form-check-label small fw-medium">
                    <i className="bi bi-envelope-paper me-1 text-primary" />
                    {editStaff
                      ? 'Send updated credentials to email (if password changed)'
                      : 'Send Staff ID (email) & password to this email address'}
                  </label>
                </div>
              </div>
              <div className="card-footer bg-light border-top px-4 py-3 d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setAddOpen(false);
                    setEditStaff(null);
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary px-4" disabled={saving}>
                  {saving
                    ? 'Saving...'
                    : editStaff
                    ? 'Update Staff'
                    : 'Add Staff & Send Mail'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* One-time Manual Credentials Modal (when SMTP is not configured or send fails) */}
      {manualCreds && (
        <ModalPortal>
        <div className="modal-backdrop-custom" role="dialog" aria-modal="true">
          <div className="modal-dialog-custom card shadow-lg border-0 overflow-hidden">
            <div className="card-modern-header d-flex justify-content-between align-items-center px-4 py-3">
              <h5 className="mb-0 fw-bold text-white">
                <i className="bi bi-key-fill me-2" />
                Staff Login Credentials
              </h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Close"
                onClick={() => setManualCreds(null)}
              />
            </div>
            <div className="card-body p-4">
              {manualCreds.reason && (
                <div className="alert alert-warning small py-2 mb-3">
                  <i className="bi bi-info-circle me-1" />
                  {manualCreds.reason}
                </div>
              )}
              <p className="small text-muted mb-3">
                Copy and share these login details with <strong>{manualCreds.name}</strong>. For
                security, this password will not be shown again.
              </p>
              <div className="p-3 rounded-3 bg-light border">
                <div className="mb-2">
                  <span className="small text-muted d-block">Staff ID (Email)</span>
                  <strong className="text-primary">{manualCreds.email}</strong>
                </div>
                <div>
                  <span className="small text-muted d-block">Password</span>
                  <strong className="font-monospace">{manualCreds.password}</strong>
                </div>
              </div>
            </div>
            <div className="card-footer bg-white d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-primary" onClick={() => void copyManualCreds()}>
                <i className="bi bi-clipboard me-1" />
                Copy Credentials
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setManualCreds(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </>
  );
}
