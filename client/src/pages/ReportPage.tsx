import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { getKolkataDate, type ReportSummaryResponse } from '@hospital/shared';
import { apiRequest, downloadBlob, getApiUrl } from '../api/client';
import { ModalPortal } from '../components/ModalPortal';
import { Preloader } from '../components/Preloader';
import { useToast } from '../context/ToastContext';

export function ReportPage() {
  const toast = useToast();
  const today = getKolkataDate();
  const firstOfMonth = `${today.slice(0, 8)}01`;

  const [showFilterModal, setShowFilterModal] = useState(false);
  const [startDate, setStartDate] = useState(firstOfMonth);
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<ReportSummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleFilterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate) {
      toast.error('Please fill in both dates.');
      return;
    }
    if (startDate > endDate) {
      toast.error('Start date cannot be later than end date.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<ReportSummaryResponse>(
        `/reports/summary?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
      );
      setReport(res);
      setShowFilterModal(false);
      if (res.rows.length === 0) {
        toast.info('No data found for the selected date range.');
      } else {
        toast.success('Report loaded successfully!');
      }
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load report');
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = async () => {
    if (!report) return;
    setExporting(true);
    try {
      await downloadBlob(
        `/reports/export/excel?startDate=${encodeURIComponent(report.startDate)}&endDate=${encodeURIComponent(report.endDate)}`,
        `OPD-IPD-Report-${report.startDate}-to-${report.endDate}.xlsx`
      );
      toast.success('Excel report downloaded');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to export Excel');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = () => {
    if (!report) return;
    window.open(
      getApiUrl(
        `/reports/export/pdf?startDate=${encodeURIComponent(report.startDate)}&endDate=${encodeURIComponent(report.endDate)}`
      ),
      '_blank',
      'noopener,noreferrer'
    );
  };

  const t = report?.totals;

  return (
    <>
      <Preloader visible={loading || exporting} label={exporting ? 'Exporting...' : 'Loading report...'} />

      <div className="pagetitle">
        <h1>Report</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item">
              <Link to="/home">Home</Link>
            </li>
            <li className="breadcrumb-item active">Report</li>
          </ol>
        </nav>
      </div>

      <section className="section dashboard">
        <div className="card shadow-sm border-0">
          <div className="card-body p-3 p-md-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div>
                {report && (
                  <span className="badge bg-light text-dark border px-3 py-2">
                    Period: {report.startDate} to {report.endDate}
                  </span>
                )}
              </div>
              <div className="d-flex gap-2 flex-wrap">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowFilterModal(true)}
                >
                  <i className="bi bi-funnel me-1" />
                  Filter
                </button>
                <button
                  type="button"
                  className="btn btn-warning"
                  disabled={!report || report.rows.length === 0 || exporting}
                  onClick={() => void handleExportExcel()}
                >
                  <i className="bi bi-file-earmark-excel me-1" />
                  Excel
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={!report || report.rows.length === 0}
                  onClick={handleExportPdf}
                >
                  <i className="bi bi-file-earmark-pdf me-1" />
                  Pdf
                </button>
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-bordered text-center report-table mb-0" id="report_table">
                <thead>
                  <tr>
                    <th rowSpan={3}>तारीख</th>
                    <th colSpan={8}>ओपीडी मरीजों (रोगियों की संख्या एवं आय)</th>
                    <th colSpan={4}>आईपीडी मरीजों (रोगियों की संख्या एवं आय)</th>
                    <th colSpan={8}>रसीद द्वारा प्राप्त आय</th>
                    <th colSpan={2}>महायोग</th>
                  </tr>
                  <tr>
                    <th colSpan={3}>जनरल ओपीडी (Rs.10.00)</th>
                    <th colSpan={3}>स्पेशल ओपीडी (Rs.30.00)</th>
                    <th colSpan={2}>योग</th>
                    <th colSpan={2}>आईपीडी (Rs.30.00)</th>
                    <th colSpan={2}>योग</th>
                    <th colSpan={2}>प्राइवेट वार्ड</th>
                    <th colSpan={2}>एक्स-रे</th>
                    <th colSpan={2}>एंटी रेबीज</th>
                    <th colSpan={2}>योग</th>
                    <th colSpan={2}>&nbsp;</th>
                  </tr>
                  <tr>
                    <th>फ्री</th>
                    <th>पेड</th>
                    <th>आय</th>
                    <th>फ्री</th>
                    <th>पेड</th>
                    <th>आय</th>
                    <th>संख्या</th>
                    <th>आय</th>
                    <th>फ्री</th>
                    <th>पेड</th>
                    <th>संख्या</th>
                    <th>आय</th>
                    <th>संख्या</th>
                    <th>आय</th>
                    <th>संख्या</th>
                    <th>आय</th>
                    <th>संख्या</th>
                    <th>आय</th>
                    <th>संख्या</th>
                    <th>आय</th>
                    <th>संख्या</th>
                    <th>आय</th>
                  </tr>
                </thead>
                <tbody>
                  {!report ? (
                    <tr>
                      <td colSpan={23} className="text-muted py-4">
                        Click <strong>Filter</strong> to select a date range and load the report.
                      </td>
                    </tr>
                  ) : report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={23} className="text-muted py-4">
                        No records found for {report.startDate} to {report.endDate}.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((row) => {
                      const opdCount =
                        row.opdFreeCount + row.opdPaidCount + row.emOpdFreeCount + row.emOpdPaidCount;
                      const opdAmt = row.opdTotalAmount + row.emOpdTotalAmount;
                      const ipdCount = row.ipdFreeCount + row.ipdPaidCount;
                      const grandCount = opdCount + ipdCount;
                      const grandAmt = opdAmt + row.ipdTotalAmount;

                      return (
                        <tr key={row.date}>
                          <td>{row.date}</td>
                          <td>{row.opdFreeCount}</td>
                          <td>{row.opdPaidCount}</td>
                          <td>{row.opdTotalAmount}</td>
                          <td>{row.emOpdFreeCount}</td>
                          <td>{row.emOpdPaidCount}</td>
                          <td>{row.emOpdTotalAmount}</td>
                          <td>{opdCount}</td>
                          <td>{opdAmt}</td>
                          <td>{row.ipdFreeCount}</td>
                          <td>{row.ipdPaidCount}</td>
                          <td>{ipdCount}</td>
                          <td>{row.ipdTotalAmount}</td>
                          <td>-</td><td>-</td><td>-</td><td>-</td>
                          <td>-</td><td>-</td><td>-</td><td>-</td>
                          <td className="fw-semibold">{grandCount}</td>
                          <td className="fw-semibold">{grandAmt}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {report && report.rows.length > 0 && t && (
                  <tfoot>
                    <tr className="fw-bold table-secondary">
                      <td>Total</td>
                      <td>{t.opdFreeCount}</td>
                      <td>{t.opdPaidCount}</td>
                      <td>{t.opdTotalAmount}</td>
                      <td>{t.emOpdFreeCount}</td>
                      <td>{t.emOpdPaidCount}</td>
                      <td>{t.emOpdTotalAmount}</td>
                      <td>{t.opdFreeCount + t.opdPaidCount + t.emOpdFreeCount + t.emOpdPaidCount}</td>
                      <td>{t.opdTotalAmount + t.emOpdTotalAmount}</td>
                      <td>{t.ipdFreeCount}</td>
                      <td>{t.ipdPaidCount}</td>
                      <td>{t.ipdFreeCount + t.ipdPaidCount}</td>
                      <td>{t.ipdTotalAmount}</td>
                      <td>-</td><td>-</td><td>-</td><td>-</td>
                      <td>-</td><td>-</td><td>-</td><td>-</td>
                      <td>{t.grandTotalPatients}</td>
                      <td>{t.grandTotalAmount}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      </section>

      {showFilterModal && (
        <ModalPortal>
        <div className="modal-backdrop-custom" role="dialog" aria-modal="true" aria-labelledby="report-filter-title">
          <div className="modal-dialog-custom card shadow-lg border-0 overflow-hidden">
            <div className="card-modern-header d-flex justify-content-between align-items-center px-4 py-3">
              <h5 className="mb-0 fw-bold text-white" id="report-filter-title">
                <i className="bi bi-calendar-range me-2" />
                Filter Report by Date Range
              </h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Close"
                onClick={() => setShowFilterModal(false)}
              />
            </div>
            <form onSubmit={(e) => void handleFilterSubmit(e)}>
              <div className="card-body py-3">
                <div className="mb-3">
                  <label htmlFor="startingdate" className="form-label fw-semibold">
                    Start Date:
                  </label>
                  <input
                    id="startingdate"
                    type="date"
                    className="form-control"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label htmlFor="enddate" className="form-label fw-semibold">
                    End Date:
                  </label>
                  <input
                    id="enddate"
                    type="date"
                    className="form-control"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="card-footer bg-white d-flex justify-content-between">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowFilterModal(false)}
                >
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  Apply Filter
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </>
  );
}
