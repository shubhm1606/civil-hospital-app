import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  DEFAULT_OPD_EXPORT_COLUMNS,
  OPD_EXPORT_COLUMN_KEYS,
  OPD_EXPORT_COLUMNS,
  type OpdExportColumnKey,
  type OpdListItemDTO,
  type OpdListResponse,
} from '@hospital/shared';
import { apiRequest, downloadBlob } from '../api/client';
import { ModalPortal } from '../components/ModalPortal';
import { InlineLoader, Preloader, TableSkeleton } from '../components/Preloader';
import { useAuth } from '../context/AuthContext';
import { useRealtimeEvent } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { printHtmlInSameTab } from '../utils/printInSameTab';

const STORAGE_KEY_EXPORT_COLS = 'hospital_opd_export_columns';

function loadSavedExportColumns(): OpdExportColumnKey[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXPORT_COLS);
    if (!raw) return [...DEFAULT_OPD_EXPORT_COLUMNS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_OPD_EXPORT_COLUMNS];
    const valid = new Set<string>(OPD_EXPORT_COLUMN_KEYS);
    const cleaned = parsed.filter((k): k is OpdExportColumnKey => typeof k === 'string' && valid.has(k));
    return cleaned.length > 0 ? cleaned : [...DEFAULT_OPD_EXPORT_COLUMNS];
  } catch {
    return [...DEFAULT_OPD_EXPORT_COLUMNS];
  }
}

type SortColumn =
  | 'opdId'
  | 'pesientname'
  | 'fatherhusband'
  | 'mobileno'
  | 'desease'
  | 'pdate'
  | 'tags'
  | 'created_by_name';

export function OpdListPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canReentry = hasPermission('opd_reentry');
  const canPrint = hasPermission('opd_list_print');
  const showActions = canReentry || canPrint;

  const [dateInput, setDateInput] = useState('');
  const [appliedDate, setAppliedDate] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortColumn>('opdId');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const [rows, setRows] = useState<OpdListItemDTO[]>([]);
  const [recordsTotal, setRecordsTotal] = useState(0);
  const [recordsFiltered, setRecordsFiltered] = useState(0);
  const [loading, setLoading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportDate, setExportDate] = useState('');
  const [selectedCols, setSelectedCols] = useState<OpdExportColumnKey[]>(loadSavedExportColumns);
  const [error, setError] = useState('');

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        draw: String(Date.now() % 100000),
        start: String(page * pageSize),
        length: String(pageSize),
        sortBy,
        sortDir,
      });
      if (appliedSearch) params.set('search', appliedSearch);
      if (appliedDate) params.set('date', appliedDate);

      const res = await apiRequest<OpdListResponse>(`/opd/list?${params.toString()}`);
      setRows(res.data);
      setRecordsTotal(res.recordsTotal);
      setRecordsFiltered(res.recordsFiltered);
    } catch (err) {
      const msg = (err as Error).message || 'Failed to load OPD list';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sortBy, sortDir, appliedSearch, appliedDate, toast]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const handleListRealtime = useCallback(() => {
    void fetchList();
  }, [fetchList]);

  useRealtimeEvent(['opd:created', 'opd:updated'], handleListRealtime);

  // Debounce global search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const handleSort = (column: SortColumn) => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('asc');
    }
    setPage(0);
  };

  const handleFilterDate = () => {
    if (!dateInput) {
      toast.warning('Please select a date');
      return;
    }
    setAppliedDate(dateInput);
    setPage(0);
  };

  const handleReset = () => {
    setDateInput('');
    setAppliedDate('');
    setSearchInput('');
    setAppliedSearch('');
    setSortBy('opdId');
    setSortDir('desc');
    setPage(0);
  };

  const openExportModal = () => {
    setExportDate(dateInput || appliedDate);
    setExportModalOpen(true);
  };

  const toggleExportColumn = (key: OpdExportColumnKey) => {
    setSelectedCols((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleConfirmExportCsv = async () => {
    if (!exportDate) {
      toast.warning('Please select a date to export CSV');
      return;
    }
    if (selectedCols.length === 0) {
      toast.warning('Please select at least one column to export');
      return;
    }
    // Preserve logical catalog order in exported CSV
    const orderedCols = OPD_EXPORT_COLUMN_KEYS.filter((k) => selectedCols.includes(k));
    try {
      localStorage.setItem(STORAGE_KEY_EXPORT_COLS, JSON.stringify(orderedCols));
    } catch {
      // ignore storage errors
    }

    setExporting(true);
    try {
      const qs = new URLSearchParams({
        date: exportDate,
        columns: orderedCols.join(','),
      });
      await downloadBlob(`/opd/export?${qs.toString()}`, `Patients-${exportDate}.csv`);
      toast.success(`Exported Patients-${exportDate}.csv (${orderedCols.length} columns)`);
      setExportModalOpen(false);
    } catch (err) {
      toast.error((err as Error).message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const handleCopyTable = async () => {
    const header = ['#', 'OPDID', 'Name', 'Father/Husband', 'Mobile', 'Medical', 'Date', 'Staff'].join('\t');
    const lines = rows.map((r) =>
      [r.rowNumber, r.opdId, r.patientName, r.fatherHusband, r.mobileNo, r.disease, r.pdate, r.createdByName].join('\t')
    );
    try {
      await navigator.clipboard.writeText([header, ...lines].join('\n'));
      toast.success('Copied current page to clipboard');
    } catch {
      toast.error('Clipboard copy failed');
    }
  };

  const totalPages = Math.max(1, Math.ceil(recordsFiltered / pageSize));
  const startIndex = recordsFiltered === 0 ? 0 : page * pageSize + 1;
  const endIndex = Math.min(recordsFiltered, (page + 1) * pageSize);

  const renderSortIcon = (col: SortColumn) => {
    if (sortBy !== col) return <i className="bi bi-arrow-down-up ms-1 opacity-50 small" />;
    return sortDir === 'asc' ? (
      <i className="bi bi-sort-up ms-1 small" />
    ) : (
      <i className="bi bi-sort-down ms-1 small" />
    );
  };

  const handlePrintSlip = async (opdId: number) => {
    setPrinting(true);
    try {
      await printHtmlInSameTab({
        apiPath: `/opd/${encodeURIComponent(opdId)}/print-html`,
        onAfterPrint: () => undefined,
      });
    } catch (err) {
      toast.error((err as Error).message || 'Failed to print OPD slip');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <>
      <Preloader visible={printing} label="Preparing slip for print..." />
      <div className="pagetitle">
        <h1>LIST</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item">
              <Link to="/home">Home</Link>
            </li>
            <li className="breadcrumb-item active">LIST</li>
          </ol>
        </nav>
      </div>

      <section className="section dashboard">
        {/* Date Filter Card */}
        <div className="card shadow-sm border-0 mb-4 overflow-hidden">
          <div className="card-header card-modern-header py-3 px-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
              <h5 className="mb-0 fw-semibold">
                <i className="bi bi-funnel me-2" />
                Patient Record Filter
              </h5>
              <span className="badge bg-white text-primary rounded-pill px-3">OPD List</span>
            </div>
          </div>
          <div className="card-body p-3 p-md-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-5">
                <label htmlFor="list-date" className="form-label fw-semibold text-dark mb-1">
                  Select Date
                </label>
                <input
                  type="date"
                  id="list-date"
                  className="form-control form-control-lg bg-light"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleFilterDate();
                  }}
                />
              </div>
              <div className="col-md-3 d-flex gap-2">
                <button
                  type="button"
                  id="filterBtn"
                  className="btn btn-primary btn-lg flex-fill"
                  onClick={handleFilterDate}
                >
                  <i className="bi bi-funnel me-1" />
                  Filter
                </button>
                <button
                  type="button"
                  id="resetBtn"
                  className="btn btn-outline-secondary btn-lg"
                  onClick={handleReset}
                >
                  Reset
                </button>
              </div>
              <div className="col-md-4 d-flex justify-content-md-end gap-2">
                <button
                  type="button"
                  className="btn btn-success btn-lg px-4"
                  onClick={openExportModal}
                  disabled={exporting}
                >
                  <i className="bi bi-download me-1" />
                  Export CSV
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Table Card */}
        <div className="card shadow-sm border-0">
          <div className="card-body p-3 p-md-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <label className="small text-muted mb-0" htmlFor="page-size">
                  Show
                </label>
                <select
                  id="page-size"
                  className="form-select form-select-sm"
                  style={{ width: 84 }}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                >
                  {[10, 25, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <span className="small text-muted">entries</span>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm ms-2"
                  onClick={() => void handleCopyTable()}
                  disabled={rows.length === 0}
                >
                  <i className="bi bi-clipboard me-1" />
                  Copy
                </button>
                {canPrint && (
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => window.print()}
                    disabled={rows.length === 0}
                  >
                    <i className="bi bi-printer me-1" />
                    Print
                  </button>
                )}
              </div>

              <div className="d-flex align-items-center gap-2">
                <label htmlFor="list-search" className="small text-muted mb-0">
                  Search:
                </label>
                <input
                  id="list-search"
                  type="search"
                  className="form-control form-control-sm"
                  style={{ minWidth: 220 }}
                  placeholder="OPD ID, Name, Mobile, Disease, Staff..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
            </div>

            {error && <div className="alert alert-danger py-2">{error}</div>}

            <div className="table-responsive">
              <table className="table table-hover table-modern align-middle mb-0" id="filter_records">
                <thead>
                  <tr>
                    <th className="text-center" style={{ width: 55 }}>#</th>
                    <th className="text-center" role="button" onClick={() => handleSort('opdId')}>
                      OPDID {renderSortIcon('opdId')}
                    </th>
                    <th role="button" onClick={() => handleSort('pesientname')}>
                      Name {renderSortIcon('pesientname')}
                    </th>
                    <th role="button" onClick={() => handleSort('fatherhusband')}>
                      Father/Husband {renderSortIcon('fatherhusband')}
                    </th>
                    <th className="text-center" role="button" onClick={() => handleSort('mobileno')}>
                      Mobile {renderSortIcon('mobileno')}
                    </th>
                    <th role="button" onClick={() => handleSort('desease')}>
                      Medical {renderSortIcon('desease')}
                    </th>
                    <th className="text-center" role="button" onClick={() => handleSort('pdate')}>
                      Date {renderSortIcon('pdate')}
                    </th>
                    <th className="text-center" role="button" onClick={() => handleSort('tags')}>
                      Mode {renderSortIcon('tags')}
                    </th>
                    <th className="text-center" role="button" onClick={() => handleSort('created_by_name')}>
                      Staff {renderSortIcon('created_by_name')}
                    </th>
                    {showActions && <th className="text-center">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeleton rows={8} cols={showActions ? 10 : 9} />
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={showActions ? 10 : 9} className="text-center py-4 text-muted">
                        No records found
                      </td>
                    </tr>
                  ) : (
                    rows.map((item) => (
                      <tr key={item.sno}>
                        <td className="text-center">{item.rowNumber}</td>
                        <td className="text-center fw-semibold">{item.opdId}</td>
                        <td>{item.patientName}</td>
                        <td>{item.fatherHusband}</td>
                        <td className="text-center">{item.mobileNo}</td>
                        <td>{item.disease}</td>
                        <td className="text-center text-nowrap">{item.pdate}</td>
                        <td className="text-center text-nowrap">
                          {(item.tags || '').toLowerCase() === 'emergency' ? (
                            <span className="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-2 py-1 fw-medium">
                              <i className="bi bi-exclamation-triangle-fill me-1" />
                              Emergency
                            </span>
                          ) : (
                            <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-2 py-1 fw-medium">
                              <i className="bi bi-shield-check me-1" />
                              General
                            </span>
                          )}
                        </td>
                        <td className="text-center text-nowrap">
                          {item.createdByName && item.createdByName !== '—' ? (
                            <span className="badge bg-light text-dark border rounded-pill px-2 py-1 fw-medium">
                              <i className="bi bi-person-badge me-1 text-primary" />
                              {item.createdByName}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        {showActions && (
                          <td className="text-center text-nowrap">
                            <div className="d-inline-flex gap-1">
                              {canReentry && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => navigate(`/opd/reentry/${item.opdId}`)}
                                >
                                  Re-Entry
                                </button>
                              )}
                              {canPrint && (
                                <button
                                  type="button"
                                  className="btn btn-outline-info btn-sm"
                                  title="Print OPD Slip"
                                  disabled={printing}
                                  onClick={() => void handlePrintSlip(item.opdId)}
                                >
                                  <i className="bi bi-printer" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3 pt-2 border-top">
              <div className="small text-muted">
                Showing {startIndex} to {endIndex} of {recordsFiltered} entries
                {recordsFiltered !== recordsTotal && ` (filtered from ${recordsTotal} total entries)`}
              </div>

              <div className="btn-group btn-group-sm" role="group" aria-label="Pagination">
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  disabled={page === 0 || loading}
                  onClick={() => setPage(0)}
                >
                  First
                </button>
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  disabled={page === 0 || loading}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </button>
                <span className="btn btn-primary disabled">
                  Page {page + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                >
                  Next
                </button>
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => setPage(totalPages - 1)}
                >
                  Last
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Column Selection Export Modal */}
      {exportModalOpen && (
        <ModalPortal>
          <div
            className="modal-backdrop-custom"
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-cols-title"
            onClick={() => !exporting && setExportModalOpen(false)}
          >
            <div
              className="modal-dialog-custom card shadow-lg border-0"
              style={{ maxWidth: 680 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="card-modern-header d-flex justify-content-between align-items-center px-4 py-3">
                <h5 className="mb-0 fw-bold text-white" id="export-cols-title">
                  <i className="bi bi-file-earmark-spreadsheet me-2" />
                  Export CSV — Select Columns
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  aria-label="Close"
                  onClick={() => setExportModalOpen(false)}
                />
              </div>
              <div className="card-body p-4">
                <div className="row g-3 align-items-end mb-3">
                  <div className="col-sm-6">
                    <label htmlFor="export-modal-date" className="form-label fw-semibold">
                      Export Date <span className="text-danger">*</span>
                    </label>
                    <input
                      id="export-modal-date"
                      type="date"
                      className="form-control"
                      value={exportDate}
                      onChange={(e) => setExportDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-sm-6 d-flex justify-content-sm-end align-items-center gap-3 flex-wrap">
                    <span className="badge bg-primary-subtle text-primary rounded-pill px-3 py-2">
                      {selectedCols.length} / {OPD_EXPORT_COLUMNS.length} selected
                    </span>
                  </div>
                </div>

                <div className="d-flex justify-content-between align-items-center mb-2">
                  <label className="form-label fw-semibold mb-0">
                    Choose columns to include in CSV:
                  </label>
                  <div className="d-flex gap-3">
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                      onClick={() => setSelectedCols([...OPD_EXPORT_COLUMN_KEYS])}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-secondary text-decoration-none fw-semibold"
                      onClick={() => setSelectedCols([...DEFAULT_OPD_EXPORT_COLUMNS])}
                    >
                      Default
                    </button>
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-danger text-decoration-none fw-semibold"
                      onClick={() => setSelectedCols([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="row g-2 bg-light rounded-3 border p-2">
                  {OPD_EXPORT_COLUMNS.map((col) => {
                    const checked = selectedCols.includes(col.key);
                    return (
                      <div key={col.key} className="col-6 col-sm-4">
                        <label
                          htmlFor={`exp_col_${col.key}`}
                          className={`d-flex align-items-center gap-2 p-2 rounded-2 border bg-white h-100 ${
                            checked ? 'border-primary shadow-sm' : 'border-light-subtle'
                          }`}
                          style={{ cursor: 'pointer' }}
                        >
                          <input
                            id={`exp_col_${col.key}`}
                            type="checkbox"
                            className="form-check-input mt-0 flex-shrink-0"
                            checked={checked}
                            onChange={() => toggleExportColumn(col.key)}
                          />
                          <span className="small fw-semibold text-dark">{col.label}</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="card-footer bg-light border-top px-4 py-3 d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setExportModalOpen(false)}
                  disabled={exporting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-success px-4"
                  disabled={exporting || !exportDate || selectedCols.length === 0}
                  onClick={() => void handleConfirmExportCsv()}
                >
                  {exporting ? (
                    <>
                      <InlineLoader />
                      Exporting...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-download me-1" />
                      Download CSV
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
