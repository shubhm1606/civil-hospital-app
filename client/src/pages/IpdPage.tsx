import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AGE_UNITS,
  GENDERS,
  getFreeOptionLabel,
  ipdCreateSchema,
  MLC_OPTIONS,
  WARD_TYPES,
  type DoctorDTO,
  type IpdLookupDTO,
  type IpdPreview,
  type IpdRecordDTO,
} from '@hospital/shared';
import { ApiClientError, apiRequest, downloadBlob } from '../api/client';
import { Preloader } from '../components/Preloader';
import { useRealtimeEvent } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { printHtmlInSameTab } from '../utils/printInSameTab';

export function IpdPage() {
  const toast = useToast();
  const [doctors, setDoctors] = useState<DoctorDTO[]>([]);
  const [preview, setPreview] = useState<IpdPreview | null>(null);
  const [opdIdInput, setOpdIdInput] = useState('');
  const [patient, setPatient] = useState<IpdLookupDTO | null>(null);
  const [referedDr, setReferedDr] = useState('');
  const [wardType, setWardType] = useState('');
  const [wardNumber, setWardNumber] = useState('');
  const [savedIpdNo, setSavedIpdNo] = useState<number | null>(null);
  const [savedSrNo, setSavedSrNo] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const [prevRes, docRes] = await Promise.all([
        apiRequest<{ status: true; data: IpdPreview }>('/ipd/preview'),
        apiRequest<{ status: true; data: DoctorDTO[] }>('/doctors/active'),
      ]);
      setPreview(prevRes.data);
      setDoctors(docRes.data);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to initialize IPD form');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleIpdRealtime = useCallback(() => {
    apiRequest<{ status: true; data: IpdPreview }>('/ipd/preview')
      .then((res) => setPreview(res.data))
      .catch(() => undefined);
    apiRequest<{ status: true; data: DoctorDTO[] }>('/doctors/active')
      .then((res) => setDoctors(res.data))
      .catch(() => undefined);
  }, []);

  useRealtimeEvent(['ipd:created', 'doctor:changed'], handleIpdRealtime);

  const handleLookup = async () => {
    const id = opdIdInput.trim();
    if (!id || !/^\d+$/.test(id)) {
      toast.warning('Please enter a valid numeric OPD ID.');
      return;
    }
    setLoading(true);
    setSavedIpdNo(null);
    setSavedSrNo(null);
    try {
      const res = await apiRequest<{ status: true; data: IpdLookupDTO }>(
        `/ipd/lookup/${encodeURIComponent(id)}`
      );
      setPatient(res.data);
      if (res.data.existingIpdNo) {
        toast.warning(
          `IPD #${res.data.existingIpdNo} already exists for OPD #${res.data.opdId}.`
        );
        setSavedIpdNo(res.data.existingIpdNo);
      } else {
        toast.success('Patient Details Fetched Successfully');
      }
    } catch (err) {
      setPatient(null);
      toast.error((err as Error).message || 'OPD details not found.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!patient) {
      toast.error('Please fetch a valid OPD record first.');
      return;
    }

    const parsed = ipdCreateSchema.safeParse({
      opdId: patient.opdId,
      referedDr,
      wardType,
      wardNumber: wardNumber === '' ? null : wardNumber,
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      toast.error('Please fix the highlighted fields.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ status: true; message: string; data: IpdRecordDTO }>('/ipd', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSavedIpdNo(res.data.ipdNo);
      setSavedSrNo(res.data.srNo);
      setErrors({});
      toast.success(`IPD #${res.data.ipdNo} saved successfully`);
    } catch (err) {
      if (err instanceof ApiClientError && err.errors) {
        setErrors(err.errors);
      }
      toast.error((err as Error).message || 'Failed to submit IPD details');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = useCallback(() => {
    setOpdIdInput('');
    setPatient(null);
    setReferedDr('');
    setWardType('');
    setWardNumber('');
    setSavedIpdNo(null);
    setSavedSrNo(null);
    setErrors({});
    void loadInitial().then(() => {
      window.setTimeout(() => {
        document.getElementById('ipd_search_opd_id')?.focus();
      }, 100);
    });
  }, [loadInitial]);

  const handlePrintIpd = async (ipdNo: number) => {
    setPrinting(true);
    try {
      await printHtmlInSameTab({
        apiPath: `/ipd/${encodeURIComponent(ipdNo)}/print-html`,
        onAfterPrint: () => {
          toast.success('Ready for next IPD entry');
          handleReset();
        },
      });
    } catch (err) {
      toast.error((err as Error).message || 'Failed to print IPD slip');
    } finally {
      setPrinting(false);
    }
  };

  const handleDownloadIpdPdf = async (ipdNo: number) => {
    try {
      await downloadBlob(`/ipd/${encodeURIComponent(ipdNo)}/pdf?download=1`, `IPD-${ipdNo}.pdf`);
      toast.success(`Downloaded IPD-${ipdNo}.pdf`);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to download IPD PDF');
    }
  };

  return (
    <>
      <Preloader
        visible={loading || saving || printing}
        label={printing ? 'Preparing IPD slip for print...' : saving ? 'Saving IPD...' : 'Loading...'}
      />

      <div className="pagetitle d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1>IPD Entry</h1>
          <nav>
            <ol className="breadcrumb">
              <li className="breadcrumb-item">
                <Link to="/home">Home</Link>
              </li>
              <li className="breadcrumb-item active">IPD Entry</li>
            </ol>
          </nav>
        </div>
        <Link to="/ipd/list" className="btn btn-outline-primary btn-sm">
          <i className="bi bi-card-list me-1" />
          IPD List / Export
        </Link>
      </div>

      <section className="section dashboard">
        <div className="card shadow-sm border-0">
          <form onSubmit={(e) => void handleSubmit(e)} noValidate>
            <div className="card-body p-3 p-md-4">
              {/* Header row */}
              <div className="row g-3 mb-4 metadata-strip p-3">
                <div className="col-md-4">
                  <label htmlFor="ipd_sr_no" className="form-label fw-semibold">
                    Sr.#
                  </label>
                  <input
                    id="ipd_sr_no"
                    type="text"
                    className="form-control fw-bold"
                    value={savedSrNo ?? preview?.serialnumber ?? ''}
                    readOnly
                    disabled
                  />
                </div>
                <div className="col-md-4">
                  <label htmlFor="ipd_search_opd_id" className="form-label fw-semibold">
                    Search OPD ID:
                  </label>
                  <div className="input-group">
                    <input
                      id="ipd_search_opd_id"
                      type="text"
                      className="form-control text-center fw-bold"
                      placeholder="Enter OPD ID"
                      value={opdIdInput}
                      onChange={(e) => setOpdIdInput(e.target.value)}
                      onBlur={() => {
                        if (opdIdInput.trim() && String(patient?.opdId ?? '') !== opdIdInput.trim()) {
                          void handleLookup();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleLookup();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void handleLookup()}
                      aria-label="Lookup OPD"
                    >
                      <i className="bi bi-search" />
                    </button>
                  </div>
                </div>
                <div className="col-md-4">
                  <label htmlFor="ipd_no" className="form-label fw-semibold">
                    IPD:
                  </label>
                  <input
                    id="ipd_no"
                    type="text"
                    className="form-control fw-bold text-primary"
                    value={savedIpdNo ?? preview?.ipdnumber ?? ''}
                    readOnly
                    disabled
                  />
                </div>
              </div>

              {patient?.existingIpdNo && (
                <div className="alert alert-warning d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <span>
                    <i className="bi bi-exclamation-triangle me-2" />
                    IPD #{patient.existingIpdNo} is already created for OPD #{patient.opdId}.
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-warning"
                    onClick={() => void handlePrintIpd(patient.existingIpdNo!)}
                  >
                    Print Existing IPD Slip
                  </button>
                </div>
              )}

              {/* Patient info (read-only from OPD) */}
              <h5 className="section-heading-modern">
                <span className="section-heading-icon">
                  <i className="bi bi-person-vcard" />
                </span>
                Personal Information
              </h5>
              <div className="row g-3 mb-4">
                <div className="col-12">
                  <label className="form-label fw-semibold">Patient&apos;s Name:</label>
                  <input type="text" className="form-control" value={patient?.patientName ?? ''} disabled />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Gender:</label>
                  <select className="form-select" value={patient?.gender ?? ''} disabled>
                    <option value="">NONE</option>
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold">Age:</label>
                  <input type="text" className="form-control" value={patient?.age ?? ''} disabled />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold">Unit:</label>
                  <select className="form-select" value={patient?.ageUnit ?? 'Year'} disabled>
                    {AGE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Father/Husband Name:</label>
                  <input type="text" className="form-control" value={patient?.fatherHusband ?? ''} disabled />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">OPD Date:</label>
                  <input type="text" className="form-control" value={patient?.pdate ?? ''} disabled />
                </div>
                <div className="col-12">
                  <label className="form-label fw-semibold">Address:</label>
                  <input type="text" className="form-control" value={patient?.address ?? ''} disabled />
                </div>
              </div>

              {/* Official Information */}
              <h5 className="section-heading-modern">
                <span className="section-heading-icon">
                  <i className="bi bi-clipboard2-pulse" />
                </span>
                Official Information
              </h5>
              <div className="row g-3">
                <div className="col-12">
                  <label htmlFor="refDr" className="form-label fw-semibold">
                    Referred By Dr: <span className="text-danger">*</span>
                  </label>
                  <select
                    id="refDr"
                    className={`form-select ${errors.referedDr ? 'is-invalid' : ''}`}
                    value={referedDr}
                    onChange={(e) => {
                      setReferedDr(e.target.value);
                      setErrors((p) => ({ ...p, referedDr: '' }));
                    }}
                  >
                    <option value="">NONE</option>
                    {doctors.map((doc) => (
                      <option key={doc.id} value={doc.nameEn}>
                        {doc.nameHi ? `${doc.nameHi} (${doc.nameEn})` : doc.nameEn}
                      </option>
                    ))}
                  </select>
                  {errors.referedDr && <div className="invalid-feedback">{errors.referedDr}</div>}
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">MLC/PMLC:</label>
                  <select className="form-select" value={patient?.mlcPmlc ?? 'NONE'} disabled>
                    {MLC_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4">
                  <label htmlFor="wardType" className="form-label fw-semibold">
                    Ward Type: <span className="text-danger">*</span>
                  </label>
                  <select
                    id="wardType"
                    className={`form-select ${errors.wardType ? 'is-invalid' : ''}`}
                    value={wardType}
                    onChange={(e) => {
                      setWardType(e.target.value);
                      setErrors((p) => ({ ...p, wardType: '' }));
                    }}
                  >
                    <option value="">None</option>
                    {WARD_TYPES.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                  {errors.wardType && <div className="invalid-feedback">{errors.wardType}</div>}
                </div>

                <div className="col-md-4">
                  <label htmlFor="wardnumber" className="form-label fw-semibold">
                    Ward Number (Optional):
                  </label>
                  <input
                    id="wardnumber"
                    type="number"
                    min={0}
                    max={999}
                    className="form-control"
                    value={wardNumber}
                    onChange={(e) => setWardNumber(e.target.value)}
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">Charges:</label>
                  <input
                    type="text"
                    className="form-control"
                    value={patient?.charges ?? ''}
                    disabled
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">IPD Charge Amount (₹):</label>
                  <input
                    type="text"
                    className="form-control fw-bold"
                    value={patient ? Number(patient.suggestedIpdAmount).toFixed(2) : ''}
                    disabled
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">OPD Amount (₹):</label>
                  <input
                    type="text"
                    className="form-control"
                    value={patient ? Number(patient.opdAmount).toFixed(2) : ''}
                    disabled
                  />
                </div>

                {patient?.charges === 'FREE' && (patient.freeOption || patient.freeDocumentNo) && (
                  <>
                    <div className="col-md-6 animate-slide-down">
                      <label className="form-label fw-semibold">
                        <i className="bi bi-patch-check me-1 text-info" />
                        Free Category:
                      </label>
                      <input
                        type="text"
                        className="form-control fw-semibold bg-light"
                        value={getFreeOptionLabel(patient.freeOption) || '—'}
                        disabled
                      />
                    </div>
                    <div className="col-md-6 animate-slide-down">
                      <label className="form-label fw-semibold">
                        <i className="bi bi-card-text me-1 text-primary" />
                        {getFreeOptionLabel(patient.freeOption) || 'Free'} Document / Card No.:
                      </label>
                      <input
                        type="text"
                        className="form-control fw-bold bg-light"
                        value={patient.freeDocumentNo || '—'}
                        disabled
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="d-flex justify-content-center flex-wrap gap-2 mt-4 pt-3 border-top">
                <button
                  type="button"
                  className="btn btn-outline-secondary px-4"
                  onClick={handleReset}
                >
                  New IPD
                </button>
                <button
                  type="submit"
                  className="btn btn-info text-white px-4"
                  disabled={!patient || Boolean(patient.existingIpdNo) || saving}
                >
                  <i className="bi bi-check2-circle me-1" />
                  Save
                </button>
                <button
                  type="button"
                  className="btn btn-warning px-4"
                  disabled={!savedIpdNo || printing}
                  onClick={() => savedIpdNo && void handlePrintIpd(savedIpdNo)}
                >
                  <i className="bi bi-printer me-1" />
                  {printing ? 'Printing...' : 'Print PDF'}
                </button>
                {savedIpdNo && (
                  <button
                    type="button"
                    className="btn btn-outline-primary px-3"
                    onClick={() => void handleDownloadIpdPdf(savedIpdNo)}
                  >
                    <i className="bi bi-download me-1" />
                    Download PDF
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
