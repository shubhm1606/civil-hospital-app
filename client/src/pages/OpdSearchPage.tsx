import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AGE_UNITS,
  AREAS,
  DISEASES,
  FREE_OPTIONS,
  GENDERS,
  getFreeOptionLabel,
  MLC_OPTIONS,
  opdUpdateSchema,
  RELATIONS,
  type OpdRecordDTO,
} from '@hospital/shared';
import { ApiClientError, apiRequest, getApiUrl } from '../api/client';
import { Preloader } from '../components/Preloader';
import { useEmergency } from '../context/EmergencyContext';
import { useToast } from '../context/ToastContext';
import { printHtmlInSameTab } from '../utils/printInSameTab';

interface SearchFormState {
  srNo: string;
  opdId: string;
  date: string;
  time: string;
  patientName: string;
  gender: string;
  age: string;
  ageUnit: string;
  relation: string;
  relationName: string;
  mobileNo: string;
  address: string;
  area: string;
  caste: string;
  disease: string;
  mlcPmlc: string;
  charges: '' | 'PAID' | 'FREE';
  freeOption: string;
  freeDocumentNo: string;
  chargeAmount: string;
  tags: 'general' | 'emergency';
}

const EMPTY_STATE: SearchFormState = {
  srNo: '',
  opdId: '',
  date: '',
  time: '',
  patientName: '',
  gender: '',
  age: '',
  ageUnit: 'Year',
  relation: 'S/O',
  relationName: '',
  mobileNo: '',
  address: '',
  area: '',
  caste: '',
  disease: '',
  mlcPmlc: 'NONE',
  charges: '',
  freeOption: '',
  freeDocumentNo: '',
  chargeAmount: '',
  tags: 'general',
};

export function OpdSearchPage() {
  const { emergency, pricing, refreshEmergency } = useEmergency();
  const toast = useToast();

  const [searchId, setSearchId] = useState('');
  const [form, setForm] = useState<SearchFormState>(EMPTY_STATE);
  const [recordLoaded, setRecordLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [chargeChanged, setChargeChanged] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lastFetchedIdRef = useRef<string>('');

  useEffect(() => {
    void refreshEmergency().catch(() => undefined);
  }, [refreshEmergency]);

  const clearRecord = () => {
    setForm(EMPTY_STATE);
    setRecordLoaded(false);
    setChargeChanged(false);
    setErrors({});
    lastFetchedIdRef.current = '';
  };

  const fetchByOpdId = async (rawId: string, force = false) => {
    const id = rawId.trim();
    if (!id) {
      clearRecord();
      return;
    }
    if (!/^\d+$/.test(id)) {
      toast.warning('Please enter a valid numeric OPD ID');
      return;
    }
    if (!force && lastFetchedIdRef.current === id && recordLoaded) {
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ status: true; data: OpdRecordDTO }>(
        `/opd/search?opdId=${encodeURIComponent(id)}`
      );
      const r = res.data;
      setForm({
        srNo: String(r.sr), // Always business sr, NEVER database sno!
        opdId: String(r.opdId),
        date: r.pdate,
        time: r.ptime12,
        patientName: r.patientName,
        gender: r.gender,
        age: r.age !== null ? String(r.age) : '',
        ageUnit: r.ageUnit || 'Year',
        relation: r.relation || 'S/O',
        relationName: r.relationName || '',
        mobileNo: r.mobileNo || '',
        address: r.address || '',
        area: r.area || '',
        caste: r.caste || '',
        disease: r.disease || '',
        mlcPmlc: r.mlcPmlc || 'NONE',
        charges: r.charges === 'FREE' ? 'FREE' : r.charges === 'PAID' ? 'PAID' : '',
        freeOption: r.freeOption ?? '',
        freeDocumentNo: r.freeDocumentNo ?? '',
        chargeAmount: r.charges ? Number(r.chargesAmount).toFixed(2) : '',
        tags: r.tags === 'emergency' ? 'emergency' : 'general',
      });
      setRecordLoaded(true);
      setChargeChanged(false);
      setErrors({});
      lastFetchedIdRef.current = String(r.opdId);
      toast.success('Fetch Record Successfully!');
    } catch {
      clearRecord();
      toast.error('No Record Found!');
    } finally {
      setLoading(false);
    }
  };

  const handleChargeChange = (nextCharge: '' | 'PAID' | 'FREE') => {
    setChargeChanged(true);
    if (nextCharge === 'PAID') {
      const tag = emergency === 'yes' ? 'emergency' : 'general';
      const amt = tag === 'emergency' ? pricing.opdEmergencyPaidAmount : pricing.opdGeneralPaidAmount;
      setForm((prev) => ({
        ...prev,
        charges: 'PAID',
        freeOption: '',
        freeDocumentNo: '',
        chargeAmount: amt.toFixed(2),
        tags: tag,
      }));
    } else if (nextCharge === 'FREE') {
      setForm((prev) => ({
        ...prev,
        charges: 'FREE',
        chargeAmount: '0.00',
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        charges: '',
        freeOption: '',
        freeDocumentNo: '',
        chargeAmount: '',
      }));
    }
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!recordLoaded || !form.opdId) {
      toast.error('Please fetch a valid OPD record first.');
      return;
    }

    const payload = {
      patientName: form.patientName,
      gender: form.gender,
      age: form.age,
      ageUnit: form.ageUnit,
      relation: form.relation,
      relationName: form.relationName,
      mobileNo: form.mobileNo,
      address: form.address,
      area: form.area,
      caste: form.caste,
      disease: form.disease,
      mlcPmlc: form.mlcPmlc,
      charges: form.charges,
      freeOption: form.charges === 'FREE' ? form.freeOption : null,
      freeDocumentNo: form.charges === 'FREE' && form.freeOption ? form.freeDocumentNo.trim() : null,
      date: form.date,
      time: form.time,
      tags: form.tags,
      preserveExistingCharge: !chargeChanged,
      chargeChanged,
    };

    const parsed = opdUpdateSchema.safeParse(payload);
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
      const res = await apiRequest<{ status: true; data: OpdRecordDTO }>(
        `/opd/${encodeURIComponent(form.opdId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(parsed.data),
        }
      );
      const r = res.data;
      setForm((prev) => ({
        ...prev,
        srNo: String(r.sr),
        date: r.pdate,
        time: r.ptime12,
        chargeAmount: Number(r.chargesAmount).toFixed(2),
        freeOption: r.freeOption ?? '',
        freeDocumentNo: r.freeDocumentNo ?? '',
        tags: r.tags === 'emergency' ? 'emergency' : 'general',
      }));
      setChargeChanged(false);
      setErrors({});
      toast.success('Details Update Successfully');
    } catch (err) {
      if (err instanceof ApiClientError && err.errors) {
        setErrors(err.errors);
      }
      toast.error((err as Error).message || 'Failed to update record');
    } finally {
      setSaving(false);
    }
  };

  const handlePrintSlip = async () => {
    if (!recordLoaded || !form.opdId) return;
    setPrinting(true);
    try {
      await printHtmlInSameTab({
        apiPath: `/opd/${encodeURIComponent(form.opdId)}/print-html`,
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
      <Preloader
        visible={loading || saving || printing}
        label={printing ? 'Preparing slip for print...' : saving ? 'Updating...' : 'Searching...'}
      />

      <div className="pagetitle">
        <h1>OPD SEARCH</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item">
              <Link to="/home">Home</Link>
            </li>
            <li className="breadcrumb-item active">OPD SEARCH</li>
          </ol>
        </nav>
      </div>

      <section className="section dashboard">
        <div className="card shadow-sm border-0">
          <form onSubmit={(e) => void handleUpdate(e)} noValidate>
            <div className="card-body p-3 p-md-4">
              {/* Metadata & Lookup Row */}
              <div className="row g-3 mb-4 metadata-strip p-3">
                <div className="col-6 col-md-3">
                  <label htmlFor="sr_no" className="form-label fw-semibold">
                    Sr.#
                  </label>
                  <input
                    type="text"
                    id="sr_no"
                    className="form-control"
                    value={form.srNo}
                    readOnly
                    disabled
                  />
                </div>
                <div className="col-12 col-md-3">
                  <label htmlFor="opd_id" className="form-label fw-semibold">
                    OPD ID:
                  </label>
                  <div className="input-group">
                    <input
                      type="text"
                      id="opd_id"
                      className="form-control text-center fw-bold"
                      placeholder="Enter OPD ID"
                      value={searchId}
                      onChange={(e) => setSearchId(e.target.value)}
                      onBlur={() => void fetchByOpdId(searchId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void fetchByOpdId(searchId, true);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void fetchByOpdId(searchId, true)}
                      aria-label="Search OPD"
                    >
                      <i className="bi bi-search" />
                    </button>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <label htmlFor="date" className="form-label fw-semibold">
                    Date:
                  </label>
                  <input
                    type="text"
                    id="date"
                    className="form-control"
                    value={form.date}
                    onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                    disabled={!recordLoaded}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label htmlFor="time" className="form-label fw-semibold">
                    Time:
                  </label>
                  <input
                    type="text"
                    id="time"
                    className="form-control"
                    value={form.time}
                    onChange={(e) => setForm((prev) => ({ ...prev, time: e.target.value }))}
                    disabled={!recordLoaded}
                  />
                </div>
              </div>

              <h5 className="section-heading-modern">
                <span className="section-heading-icon">
                  <i className="bi bi-person-vcard" />
                </span>
                Personal Information
              </h5>
              <div className="row g-3 mb-4">
                <div className="col-12">
                  <label htmlFor="patient_name" className="form-label fw-semibold">
                    Patient&apos;s Name:
                  </label>
                  <input
                    type="text"
                    id="patient_name"
                    className={`form-control ${errors.patientName ? 'is-invalid' : ''}`}
                    value={form.patientName}
                    onChange={(e) => setForm((p) => ({ ...p, patientName: e.target.value }))}
                    disabled={!recordLoaded}
                  />
                  {errors.patientName && (
                    <div className="invalid-feedback">{errors.patientName}</div>
                  )}
                </div>

                <div className="col-md-6">
                  <label htmlFor="gender" className="form-label fw-semibold">
                    Gender:
                  </label>
                  <select
                    id="gender"
                    className={`form-select ${errors.gender ? 'is-invalid' : ''}`}
                    value={form.gender}
                    onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))}
                    disabled={!recordLoaded}
                  >
                    <option value="">NONE</option>
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-6 col-md-3">
                  <label htmlFor="age" className="form-label fw-semibold">
                    Age:
                  </label>
                  <input
                    type="number"
                    id="age"
                    min={0}
                    max={150}
                    className={`form-control ${errors.age ? 'is-invalid' : ''}`}
                    value={form.age}
                    onChange={(e) => setForm((p) => ({ ...p, age: e.target.value }))}
                    disabled={!recordLoaded}
                  />
                </div>

                <div className="col-6 col-md-3">
                  <label htmlFor="days" className="form-label fw-semibold">
                    Unit:
                  </label>
                  <select
                    id="days"
                    className="form-select"
                    value={form.ageUnit}
                    onChange={(e) => setForm((p) => ({ ...p, ageUnit: e.target.value }))}
                    disabled={!recordLoaded}
                  >
                    {AGE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-2">
                  <label htmlFor="relation" className="form-label fw-semibold">
                    Relation:
                  </label>
                  <select
                    id="relation"
                    className="form-select"
                    value={form.relation}
                    onChange={(e) => setForm((p) => ({ ...p, relation: e.target.value }))}
                    disabled={!recordLoaded}
                  >
                    {RELATIONS.map((rel) => (
                      <option key={rel.value} value={rel.value}>
                        {rel.value}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-5">
                  <label htmlFor="father_husband_name" className="form-label fw-semibold">
                    Father/Husband Name:
                  </label>
                  <input
                    type="text"
                    id="father_husband_name"
                    className={`form-control ${errors.relationName ? 'is-invalid' : ''}`}
                    value={form.relationName}
                    onChange={(e) => setForm((p) => ({ ...p, relationName: e.target.value }))}
                    disabled={!recordLoaded}
                  />
                </div>

                <div className="col-md-5">
                  <label htmlFor="mobile_no" className="form-label fw-semibold">
                    Mobile No:
                  </label>
                  <input
                    type="tel"
                    id="mobile_no"
                    maxLength={10}
                    className="form-control"
                    value={form.mobileNo}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, mobileNo: e.target.value.replace(/\D/g, '') }))
                    }
                    disabled={!recordLoaded}
                  />
                </div>

                <div className="col-12">
                  <label htmlFor="address" className="form-label fw-semibold">
                    Address:
                  </label>
                  <input
                    type="text"
                    id="address"
                    className={`form-control ${errors.address ? 'is-invalid' : ''}`}
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    disabled={!recordLoaded}
                  />
                </div>

                <div className="col-md-6">
                  <label htmlFor="area" className="form-label fw-semibold">
                    Area:
                  </label>
                  <select
                    id="area"
                    className="form-select"
                    value={form.area}
                    onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
                    disabled={!recordLoaded}
                  >
                    <option value="">NONE</option>
                    {AREAS.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-6">
                  <label htmlFor="caste" className="form-label fw-semibold">
                    Caste:
                  </label>
                  <input
                    type="text"
                    id="caste"
                    className="form-control"
                    value={form.caste}
                    onChange={(e) => setForm((p) => ({ ...p, caste: e.target.value }))}
                    disabled={!recordLoaded}
                  />
                </div>
              </div>

              <h5 className="section-heading-modern">
                <span className="section-heading-icon">
                  <i className="bi bi-clipboard2-pulse" />
                </span>
                Official Information
              </h5>
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="disease" className="form-label fw-semibold">
                    Disease:
                  </label>
                  <select
                    id="disease"
                    className={`form-select ${errors.disease ? 'is-invalid' : ''}`}
                    value={form.disease}
                    onChange={(e) => setForm((p) => ({ ...p, disease: e.target.value }))}
                    disabled={!recordLoaded}
                  >
                    <option value="">NONE</option>
                    {DISEASES.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-6">
                  <label htmlFor="mlc_pmlc" className="form-label fw-semibold">
                    MLC/PMLC:
                  </label>
                  <select
                    id="mlc_pmlc"
                    className="form-select"
                    value={form.mlcPmlc}
                    onChange={(e) => setForm((p) => ({ ...p, mlcPmlc: e.target.value }))}
                    disabled={!recordLoaded}
                  >
                    {MLC_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4">
                  <label htmlFor="charges" className="form-label fw-semibold">
                    Charges:
                  </label>
                  <select
                    id="charges"
                    className={`form-select ${errors.charges ? 'is-invalid' : ''}`}
                    value={form.charges}
                    onChange={(e) =>
                      handleChargeChange(e.target.value as '' | 'PAID' | 'FREE')
                    }
                    disabled={!recordLoaded}
                  >
                    <option value="">NONE</option>
                    <option value="PAID">PAID</option>
                    <option value="FREE">FREE</option>
                  </select>
                </div>

                <div className="col-md-4">
                  {form.charges === 'FREE' && (
                    <div className="animate-slide-down">
                      <label htmlFor="free_option" className="form-label fw-semibold">
                        Free Option:
                      </label>
                      <select
                        id="free_option"
                        className={`form-select ${errors.freeOption ? 'is-invalid' : ''}`}
                        value={form.freeOption}
                        onChange={(e) => {
                          setForm((p) => ({ ...p, freeOption: e.target.value }));
                          setChargeChanged(true);
                        }}
                        disabled={!recordLoaded}
                      >
                        <option value="">Select Option</option>
                        {FREE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="col-md-4">
                  <label htmlFor="charge_amount" className="form-label fw-semibold">
                    Charge Amount (₹):
                  </label>
                  <input
                    type="text"
                    id="charge_amount"
                    className="form-control fw-bold"
                    value={form.chargeAmount}
                    readOnly
                    disabled
                  />
                </div>

                {form.charges === 'FREE' && form.freeOption && (
                  <div className="col-md-6 animate-slide-down">
                    <label htmlFor="free_document_no" className="form-label fw-semibold">
                      <i className="bi bi-card-text me-1 text-primary" />
                      {getFreeOptionLabel(form.freeOption)} Document / Card No.:
                    </label>
                    <input
                      type="text"
                      id="free_document_no"
                      maxLength={100}
                      className="form-control"
                      placeholder={`Enter ${getFreeOptionLabel(form.freeOption)} number (optional)`}
                      value={form.freeDocumentNo}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, freeDocumentNo: e.target.value }));
                        setChargeChanged(true);
                      }}
                      disabled={!recordLoaded}
                    />
                  </div>
                )}
              </div>

              <div className="d-flex justify-content-center flex-wrap gap-2 mt-4 pt-3 border-top">
                <button
                  type="submit"
                  id="update"
                  className="btn btn-success px-4"
                  disabled={!recordLoaded || saving}
                >
                  <i className="bi bi-check2-circle me-1" />
                  Update
                </button>
                <button
                  type="button"
                  id="pdfButton"
                  className="btn btn-info text-white px-4"
                  disabled={!recordLoaded || printing}
                  onClick={() => void handlePrintSlip()}
                >
                  <i className="bi bi-printer me-1" />
                  {printing ? 'Printing...' : 'Print PDF'}
                </button>
                {recordLoaded && (
                  <button
                    type="button"
                    className="btn btn-outline-primary px-3"
                    onClick={() =>
                      window.open(
                        getApiUrl(`/opd/${form.opdId}/pdf?download=1`),
                        '_blank',
                        'noopener,noreferrer'
                      )
                    }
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
