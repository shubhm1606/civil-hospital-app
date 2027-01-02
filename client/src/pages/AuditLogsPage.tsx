import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AuditLogDTO, AuditLogListResponse } from '@hospital/shared';
import { apiRequest, downloadBlob } from '../api/client';
import { InlineLoader, TableSkeleton } from '../components/Preloader';
import { useToast } from '../context/ToastContext';

const ACTION_OPTIONS = [
  { value: '', label: 'All Actions' },
  { value: 'LOGIN', label: 'Login' },
  { value: 'OPD_CREATE', label: 'OPD Created' },
  { value: 'OPD_UPDATE', label: 'OPD Updated' },
  { value: 'IPD_CREATE', label: 'IPD Created' },
  { value: 'MODE_CHANGE', label: 'Mode Changed' },
  { value: 'DOCTOR_CREATE', label: 'Doctor Added' },
  { value: 'DOCTOR_UPDATE', label: 'Doctor Updated' },
  { value: 'DOCTOR_DELETE', label: 'Doctor Deleted' },
  { value: 'STAFF_CREATE', label: 'Staff Added' },
  { value: 'STAFF_UPDATE', label: 'Staff Updated' },
  { value: 'STAFF_PERMISSIONS_UPDATE', label: 'Permissions Changed' },
  { value: 'STAFF_DELETE', label: 'Staff Deleted' },
  { value: 'PRICING_UPDATE', label: 'Pricing Updated' },
  { value: 'EMAIL_SETTINGS_UPDATE', label: 'Email Settings' },
  { value: 'BRANDING_UPDATE', label: 'Branding Updated' },
  { value: 'BRANDING_RESET', label: 'Branding Reset' },
  { value: 'BACKUP_DOWNLOAD', label: 'Backup Downloaded' },
];

function getActionBadgeClass(action: string): string {
  if (action.includes('DELETE') || action.includes('RESET')) return 'bg-danger-subtle text-danger';
  if (action === 'STAFF_PERMISSIONS_UPDATE') return 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
  if (action.includes('CREATE')) return 'bg-success-subtle text-success';
  if (action.includes('UPDATE') || action.includes('MODE')) return 'bg-primary-subtle text-primary';
  if (action === 'BACKUP_DOWNLOAD') return 'bg-info-subtle text-info';
  return 'bg-secondary-subtle text-secondary';
}

function formatAuditTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function AuditLogsPage() {
  const toast = useToast();
  const [rows, setRows] = useState<AuditLogDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize] = useState(25);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [backingUp, setBackingUp] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (appliedSearch) qs.set('search', appliedSearch);
      if (actionFilter) qs.set('action', actionFilter);
      const res = await apiRequest<AuditLogListResponse>(`/audit?${qs.toString()}`);
      setRows(res.data);
      setTotal(res.total);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, appliedSearch, actionFilter, toast]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleDownloadBackup = async () => {
    setBackingUp(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await downloadBlob('/audit/backup', `hospital-backup-${today}.json`);
      toast.success('Database backup downloaded successfully!');
      void loadLogs();
    } catch (err) {
      toast.error((err as Error).message || 'Backup download failed');
    } finally {
      setBackingUp(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      <div className="pagetitle d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1>Audit Logs &amp; Backup</h1>
          <nav>
            <ol className="breadcrumb">
              <li className="breadcrumb-item">
                <Link to="/home">Home</Link>
              </li>
              <li className="breadcrumb-item active">Audit Logs</li>
            </ol>
          </nav>
        </div>

        <button
          type="button"
          className="btn btn-success fw-semibold px-4"
          disabled={backingUp}
          onClick={() => void handleDownloadBackup()}
        >
          {backingUp ? (
            <>
              <InlineLoader />
              Preparing Backup...
            </>
          ) : (
            <>
              <i className="bi bi-cloud-arrow-down me-2" />
              Download DB Backup (JSON)
            </>
          )}
        </button>
      </div>

      <section className="section dashboard">
        <div className="card shadow-sm border-0 overflow-hidden">
          <div className="card-header card-modern-header py-3 px-4 d-flex justify-content-between align-items-center flex-wrap gap-2">
            <span className="fw-bold">
              <i className="bi bi-shield-check me-2" />
              Staff Activity History
            </span>
            <span className="badge bg-white text-dark rounded-pill px-3">
              {total} Events
            </span>
          </div>

          <div className="card-body p-3 p-md-4">
            <div className="row g-2 mb-3 align-items-end">
              <div className="col-md-5">
                <label htmlFor="audit_search" className="form-label small fw-semibold mb-1">
                  Search User, ID, or Summary
                </label>
                <div className="input-group">
                  <input
                    id="audit_search"
                    type="text"
                    className="form-control"
                    placeholder="Search staff name, OPD #, action..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setPage(0);
                        setAppliedSearch(searchInput.trim());
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setPage(0);
                      setAppliedSearch(searchInput.trim());
                    }}
                  >
                    <i className="bi bi-search" />
                  </button>
                </div>
              </div>

              <div className="col-md-4">
                <label htmlFor="audit_action" className="form-label small fw-semibold mb-1">
                  Filter by Action
                </label>
                <select
                  id="audit_action"
                  className="form-select"
                  value={actionFilter}
                  onChange={(e) => {
                    setPage(0);
                    setActionFilter(e.target.value);
                  }}
                >
                  {ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-3 d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary w-100"
                  onClick={() => {
                    setSearchInput('');
                    setAppliedSearch('');
                    setActionFilter('');
                    setPage(0);
                  }}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="btn btn-outline-primary w-100"
                  onClick={() => void loadLogs()}
                >
                  <i className="bi bi-arrow-clockwise me-1" />
                  Refresh
                </button>
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-hover table-modern align-middle mb-0">
                <thead>
                  <tr>
                    <th style={{ width: 165 }}>Date &amp; Time (IST)</th>
                    <th style={{ width: 170 }}>User</th>
                    <th style={{ width: 160 }}>Action</th>
                    <th>Summary</th>
                    <th style={{ width: 120 }} className="text-center">IP</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeleton rows={8} cols={5} />
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        No activity logs found
                      </td>
                    </tr>
                  ) : (
                    rows.map((item) => (
                      <tr key={item.id}>
                        <td className="small text-nowrap text-muted">
                          {formatAuditTime(item.createdAt)}
                        </td>
                        <td>
                          <div className="fw-semibold small">{item.userName}</div>
                          <span className="badge bg-light text-dark border" style={{ fontSize: '0.68rem' }}>
                            {item.userRole === 'admin' ? 'Admin' : 'Staff'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge rounded-pill px-2 py-1 ${getActionBadgeClass(item.action)}`}>
                            {item.action.replaceAll('_', ' ')}
                          </span>
                        </td>
                        <td className="small">{item.summary}</td>
                        <td className="text-center small text-muted">{item.ipAddress || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3 pt-2 border-top">
              <div className="small text-muted">
                Page {page + 1} of {totalPages} &bull; {total} total events
              </div>
              <div className="btn-group btn-group-sm">
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  disabled={page === 0 || loading}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
