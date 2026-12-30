import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AGE_UNITS,
  AREAS,
  DISEASES,
  FREE_OPTIONS,
  GENDERS,
  getFreeOptionLabel,
  MLC_OPTIONS,
  opdCreateSchema,
  RELATIONS,
  type OpdPreview,
  type OpdRecordDTO,
} from '@hospital/shared';
import { ApiClientError, apiRequest, downloadBlob } from '../api/client';
import { Preloader } from '../components/Preloader';
import { TransliterateInput } from '../components/TransliterateInput';
import { useEmergency } from '../context/EmergencyContext';
import { useRealtimeEvent } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { printHtmlInSameTab } from '../utils/printInSameTab';

interface OpdFormState {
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

const EMPTY_FORM: OpdFormState = {
  srNo: '',
  opdId: '',
  date: '',
  time: '',
  patientName: '',
  gender: 'Male',
  age: '',
  ageUnit: 'Year',
  relation: 'S/O',
  relationName: '',
  mobileNo: '',
  address: '',
  area: '',
  caste: '',
  disease: 'General Medicine',
  mlcPmlc: 'NONE',
  charges: '',
  freeOption: '',
  freeDocumentNo: '',
  chargeAmount: '',
  tags: 'general',
};

export function OpdFormPage() {
  const { opdId: reentryParam } = useParams<{ opdId?: string }>();
  const isReentryMode = Boolean(reentryParam);
  const navigate = useNavigate();
  const toast = useToast();
  const { emergency, pricing, refreshEmergency } = useEmergency();

  const [form, setForm] = useState<OpdFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [savedRecordId, setSavedRecordId] = useState<number | null>(null);
  const [chargeLocked, setChargeLocked] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const announcedModeRef = useRef(false);

  const loadPreview = useCallback(
    async (options?: { announceMode?: boolean }) => {
      setLoading(true);
      try {
        const res = await apiRequest<{ status: true; data: OpdPreview }>('/opd/preview');
        const p = res.data;
        setForm({
          ...EMPTY_FORM,
          srNo: String(p.serialnumber),
          opdId: String(p.opdnumber),
          date: p.date,
          time: p.time,
          tags: p.emergency === 'yes' ? 'emergency' : 'general',
        });
        setSavedRecordId(null);
        setChargeLocked(false);
        setErrors({});
        setDirty(false);
        if (options?.announceMode && !announcedModeRef.current) {
          announcedModeRef.current = true;
          toast.info(p.emergency === 'yes' ? 'Emergency OPD Working' : 'General OPD Working');
        }
      } catch (err) {
        toast.error((err as Error).message || 'Failed to load OPD preview');
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  const loadExistingForReentry = useCallback(
    async (id: string) => {
      setLoading(true);
      try {
        // Re-entry copies patient details from the old OPD into a BRAND-NEW OPD entry
        // with fresh Sr.# / OPD ID, current IST date & time, and current General/Emergency mode.
        const [previewRes, recordRes] = await Promise.all([
          apiRequest<{ status: true; data: OpdPreview }>('/opd/preview'),
          apiRequest<{ status: true; data: OpdRecordDTO }>(`/opd/${encodeURIComponent(id)}`),
        ]);
        const p = previewRes.data;
        const r = recordRes.data;
        setForm({
          srNo: String(p.serialnumber),
          opdId: String(p.opdnumber),
          date: p.date,
          time: p.time,
          patientName: r.patientName,
          gender: r.gender || 'Male',
          age: r.age !== null ? String(r.age) : '',
          ageUnit: r.ageUnit || 'Year',
          relation: r.relation || 'S/O',
          relationName: r.relationName || '',
          mobileNo: r.mobileNo || '',
          address: r.address || '',
          area: r.area || '',
          caste: r.caste || '',
          disease: r.disease || 'General Medicine',
          mlcPmlc: r.mlcPmlc || 'NONE',
          charges: '',
          freeOption: '',
          freeDocumentNo: '',
          chargeAmount: '',
          tags: p.emergency === 'yes' ? 'emergency' : 'general',
        });
        setSavedRecordId(null);
        setChargeLocked(false);
        setErrors({});
        setDirty(false);
        if (r.area || r.caste) setShowExtras(true);
        if (!announcedModeRef.current) {
          announcedModeRef.current = true;
          toast.info(
            `Copied patient details from OPD #${r.opdId} — ${
              p.emergency === 'yes' ? 'Emergency OPD Working' : 'General OPD Working'
            }`
          );
        }
      } catch (err) {
        toast.error((err as Error).message || 'OPD record not found');
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void refreshEmergency().catch(() => undefined);
    if (isReentryMode && reentryParam) {
      void loadExistingForReentry(reentryParam);
    } else {
      void loadPreview({ announceMode: true });
    }
  }, [isReentryMode, reentryParam, loadExistingForReentry, loadPreview, refreshEmergency]);

  // If another staff PC saves a new OPD while this form is unsaved (New Entry OR Re-entry),
  // gently refresh ONLY the preview Sr.# / OPD ID / Date without touching patient fields!
  const handleOpdRealtime = useCallback(() => {
    if (savedRecordId !== null) return;
    apiRequest<{ status: true; data: OpdPreview }>('/opd/preview')
      .then((res) => {
        setForm((prev) => ({
          ...prev,
          srNo: String(res.data.serialnumber),
          opdId: String(res.data.opdnumber),
          date: res.data.date,
          tags: res.data.emergency === 'yes' ? 'emergency' : 'general',
        }));
      })
      .catch(() => undefined);
  }, [savedRecordId]);

  useRealtimeEvent(['opd:created'], handleOpdRealtime);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const updateField = <K extends keyof OpdFormState>(key: K, value: OpdFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    if (errors[key]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const handleChargeTypeChange = (nextCharge: '' | 'PAID' | 'FREE') => {
    setDirty(true);
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy.charges;
      delete copy.freeOption;
      return copy;
    });

    const activeTag = emergency === 'yes' ? 'emergency' : 'general';
    if (nextCharge === 'PAID') {
      const amt =
        activeTag === 'emergency' ? pricing.opdEmergencyPaidAmount : pricing.opdGeneralPaidAmount;
      setForm((prev) => ({
        ...prev,
        charges: 'PAID',
        freeOption: '',
        freeDocumentNo: '',
        chargeAmount: amt.toFixed(2),
        tags: activeTag,
      }));
    } else if (nextCharge === 'FREE') {
      setForm((prev) => ({
        ...prev,
        charges: 'FREE',
        chargeAmount: '0.00',
        tags: activeTag,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        charges: '',
        freeOption: '',
        freeDocumentNo: '',
        chargeAmount: '',
        tags: activeTag,
      }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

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
    };

    const validation = opdCreateSchema.safeParse(payload);
    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of validation.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      toast.error('Please fix the highlighted fields.');
      return;
    }

    setSaving(true);
    try {
      // Both New Entry and Re-entry (from OPD List) create a BRAND-NEW OPD record
      // with atomic Sr.# / OPD ID, current IST date/time, and current General/Emergency mode.
      // To edit/correct an existing record in place, use OPD Search (/opd/search).
      const res = await apiRequest<{ status: true; message: string; data: OpdRecordDTO }>('/opd', {
        method: 'POST',
        body: JSON.stringify(validation.data),
      });
      const r = res.data;
      setForm((prev) => ({
        ...prev,
        srNo: String(r.sr),
        opdId: String(r.opdId),
        date: r.pdate,
        time: r.ptime12,
        chargeAmount: Number(r.chargesAmount).toFixed(2),
        freeOption: r.freeOption ?? '',
        freeDocumentNo: r.freeDocumentNo ?? '',
        tags: r.tags === 'emergency' ? 'emergency' : 'general',
      }));
      setSavedRecordId(r.opdId);
      setChargeLocked(true);
      setDirty(false);
      setErrors({});
      toast.success(
        isReentryMode
          ? `Re-entry saved as NEW OPD #${r.opdId}`
          : `OPD #${r.opdId} saved successfully`
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.errors) {
        setErrors(err.errors);
      }
      toast.error((err as Error).message || 'Failed to save OPD record');
    } finally {
      setSaving(false);
    }
  };

  const handleNewPatient = () => {
    if (dirty && !window.confirm('Discard unsaved changes and start a new OPD entry?')) {
      return;
    }
    if (isReentryMode) {
      navigate('/opd/new');
    } else {
      void loadPreview();
    }
  };

  const prepareNextEntry = useCallback(async () => {
    setDirty(false);
    setSavedRecordId(null);
    if (isReentryMode) {
      navigate('/opd/new');
      return;
    }
    await loadPreview();
    window.setTimeout(() => {
      document.getElementById('patient_name')?.focus();
    }, 100);
  }, [isReentryMode, loadPreview, navigate]);

  const handlePrintPdf = async () => {
    if (!savedRecordId) return;
    setPrinting(true);
    try {
      await printHtmlInSameTab({
        apiPath: `/opd/${encodeURIComponent(savedRecordId)}/print-html`,
        onAfterPrint: () => {
          toast.success('Ready for next OPD entry');
          void prepareNextEntry();
        },
      });
    } catch (err) {
      toast.error((err as Error).message || 'Failed to print OPD slip');
    } finally {
      setPrinting(false);
    }
  };

  const handleDirectDownloadPdf = async () => {
    if (!savedRecordId) return;
    try {
      await downloadBlob(`/opd/${savedRecordId}/pdf?download=1`, `OPD-${savedRecordId}.pdf`);
      toast.success(`Downloaded OPD-${savedRecordId}.pdf`);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to download PDF');
    }
  };

  return (
    <>
      <Preloader
        visible={loading || saving || printing}
        label={printing ? 'Preparing slip for print...' : saving ? 'Saving OPD...' : 'Loading...'}
      />

      <div className="pagetitle d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1 className="d-flex align-items-center gap-2">
            OPD
            <span
              className={`badge fs-6 ${
                isReentryMode ? 'bg-warning text-dark' : 'bg-primary'
              }`}
            >
              {isReentryMode ? `Re-entry • New from #${reentryParam}` : 'New Entry'}
            </span>
          </h1>
          <nav>
            <ol className="breadcrumb">
              <li className="breadcrumb-item">
                <Link to="/home">Home</Link>
              </li>
              <li className="breadcrumb-item active">
                {isReentryMode ? 'OPD Re-entry' : 'OPD'}
              </li>
            </ol>
          </nav>
        </div>

        <div className="d-flex align-items-center gap-2">
          <span
            className={`badge px-3 py-2 ${
              emergency === 'yes' ? 'bg-danger' : 'bg-success'
            }`}
          >
            {emergency === 'yes' ? 'Emergency OPD Working' : 'General OPD Working'}
          </span>
        </div>
      </div>

      <section className="section dashboard">
        <div className="card shadow-sm border-0">
          <form id="opd-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
            <div className="card-body p-3 p-md-4">
              {isReentryMode && !savedRecordId && (
                <div className="alert alert-info py-2 px-3 small mb-3 d-flex align-items-center gap-2">
                  <i className="bi bi-arrow-repeat fs-5 flex-shrink-0" />
                  <div>
                    Patient details copied from old <strong>OPD #{reentryParam}</strong>. Saving will
                    create a <strong>NEW OPD entry</strong> with current date, time, new OPD number,
                    and active mode (<strong>{emergency === 'yes' ? 'Emergency' : 'General'}</strong>).
                  </div>
                </div>
              )}
              {/* Metadata Row */}
              <div className="row g-3 mb-4 metadata-strip p-3">
                <div className="col-6 col-md-3">
                  <label htmlFor="sr_no" className="form-label fw-semibold">
                    Sr.#
                  </label>
                  <input
                    type="text"
                    id="sr_no"
                    className="form-control fw-bold tabular-nums"
                    value={form.srNo}
                    readOnly
                    disabled
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label htmlFor="opd_id" className="form-label fw-semibold">
                    OPD ID:
                  </label>
                  <input
                    type="text"
                    id="opd_id"
                    className="form-control fw-bold text-primary tabular-nums"
                    value={form.opdId}
                    readOnly
                    disabled
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label htmlFor="date" className="form-label fw-semibold">
                    Date:
                  </label>
                  <input
                    type="text"
                    id="date"
                    className="form-control tabular-nums"
                    value={form.date}
                    readOnly
                    disabled
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label htmlFor="time" className="form-label fw-semibold">
                    Time:
                  </label>
                  <input
                    type="text"
                    id="time"
                    className="form-control tabular-nums"
                    value={form.time}
                    readOnly
                    disabled
                  />
                </div>
              </div>

              {/* Personal Information */}
              <h5 className="section-heading-modern">
                <span className="section-heading-icon">
                  <i className="bi bi-person-vcard" />
                </span>
                Personal Information
              </h5>

              <div className="row g-3 mb-4">
                <div className="col-12">
                  <label htmlFor="patient_name" className="form-label fw-semibold">
                    Patient&apos;s Name: <span className="text-danger">*</span>
                  </label>
                  <TransliterateInput
                    id="patient_name"
                    name="patient_name"
                    value={form.patientName}
                    onChange={(v) => updateField('patientName', v)}
                    placeholder="Type in English e.g. Shubham (Ctrl+Enter to convert)"
                    required
                    error={errors.patientName}
                  />
                </div>

                <div className="col-md-6">
                  <label htmlFor="gender" className="form-label fw-semibold">
                    Gender: <span className="text-danger">*</span>
                  </label>
                  <select
                    id="gender"
                    name="gender"
                    className={`form-select ${errors.gender ? 'is-invalid' : ''}`}
                    value={form.gender}
                    onChange={(e) => updateField('gender', e.target.value)}
                    required
                  >
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  {errors.gender && <div className="invalid-feedback">{errors.gender}</div>}
                </div>

                <div className="col-6 col-md-3">
                  <label htmlFor="age" className="form-label fw-semibold">
                    Age: <span className="text-danger">*</span>
                  </label>
                  <input
                    type="number"
                    id="age"
                    name="age"
                    min={0}
                    max={150}
                    className={`form-control ${errors.age ? 'is-invalid' : ''}`}
                    value={form.age}
                    onChange={(e) => updateField('age', e.target.value)}
                    required
                  />
                  {errors.age && <div className="invalid-feedback">{errors.age}</div>}
                </div>

                <div className="col-6 col-md-3">
                  <label htmlFor="days" className="form-label fw-semibold">
                    Unit: <span className="text-danger">*</span>
                  </label>
                  <select
                    id="days"
                    name="days"
                    className="form-select"
                    value={form.ageUnit}
                    onChange={(e) => updateField('ageUnit', e.target.value)}
                  >
                    {AGE_UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-2">
                  <label htmlFor="relation" className="form-label fw-semibold">
                    Relation: <span className="text-danger">*</span>
                  </label>
                  <select
                    id="relation"
                    name="relation"
                    className={`form-select ${errors.relation ? 'is-invalid' : ''}`}
                    value={form.relation}
                    onChange={(e) => updateField('relation', e.target.value)}
                  >
                    {RELATIONS.map((rel) => (
                      <option key={rel.value} value={rel.value}>
                        {rel.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-6">
                  <label htmlFor="father_husband_name" className="form-label fw-semibold">
                    Father/Husband Name: <span className="text-danger">*</span>
                  </label>
                  <TransliterateInput
                    id="father_husband_name"
                    name="father_husband_name"
                    value={form.relationName}
                    onChange={(v) => updateField('relationName', v)}
                    placeholder="Type in English e.g. Bhimrao"
                    required
                    error={errors.relationName}
                  />
                </div>

                <div className="col-md-4">
                  <label htmlFor="mobile_no" className="form-label fw-semibold">
                    Mobile No:
                  </label>
                  <input
                    type="tel"
                    id="mobile_no"
                    name="mobile_no"
                    maxLength={10}
                    className={`form-control ${errors.mobileNo ? 'is-invalid' : ''}`}
                    value={form.mobileNo}
                    onChange={(e) => updateField('mobileNo', e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 10 digit mobile number"
                  />
                  {errors.mobileNo && <div className="invalid-feedback">{errors.mobileNo}</div>}
                </div>

                <div className="col-12">
                  <label htmlFor="address" className="form-label fw-semibold">
                    Address: <span className="text-danger">*</span>
                  </label>
                  <TransliterateInput
                    id="address"
                    name="address"
                    value={form.address}
                    onChange={(v) => updateField('address', v)}
                    placeholder="Type address in English"
                    required
                    error={errors.address}
                  />
                </div>

                <div className="col-12">
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    onClick={() => setShowExtras((prev) => !prev)}
                  >
                    <i className={`bi ${showExtras ? 'bi-chevron-up' : 'bi-chevron-down'} me-1`} />
                    {showExtras ? 'Hide optional fields (Area / Caste)' : 'Show optional fields (Area / Caste)'}
                  </button>
                </div>

                {showExtras && (
                  <>
                    <div className="col-md-6">
                      <label htmlFor="area" className="form-label fw-semibold">
                        Area:
                      </label>
                      <select
                        id="area"
                        name="area"
                        className="form-select"
                        value={form.area}
                        onChange={(e) => updateField('area', e.target.value)}
                      >
                        <option value="">Select Area</option>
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
                        name="caste"
                        className="form-control"
                        value={form.caste}
                        onChange={(e) => updateField('caste', e.target.value)}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Official Information */}
              <h5 className="section-heading-modern">
                <span className="section-heading-icon">
                  <i className="bi bi-clipboard2-pulse" />
                </span>
                Official Information
              </h5>

              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="disease" className="form-label fw-semibold">
                    Disease: <span className="text-danger">*</span>
                  </label>
                  <select
                    id="disease"
                    name="disease"
                    className={`form-select ${errors.disease ? 'is-invalid' : ''}`}
                    value={form.disease}
                    onChange={(e) => updateField('disease', e.target.value)}
                    required
                  >
                    <option value="">Select Disease</option>
                    {DISEASES.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  {errors.disease && <div className="invalid-feedback">{errors.disease}</div>}
                </div>

                <div className="col-md-6">
                  <label htmlFor="mlc_pmlc" className="form-label fw-semibold">
                    MLC/PMLC:
                  </label>
                  <select
                    id="mlc_pmlc"
                    name="mlc_pmlc"
                    className="form-select"
                    value={form.mlcPmlc}
                    onChange={(e) => updateField('mlcPmlc', e.target.value)}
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
                    Charges: <span className="text-danger">*</span>
                  </label>
                  <select
                    id="charges"
                    name="charges"
                    className={`form-select ${errors.charges ? 'is-invalid' : ''}`}
                    value={form.charges}
                    onChange={(e) =>
                      handleChargeTypeChange(e.target.value as '' | 'PAID' | 'FREE')
                    }
                    disabled={chargeLocked}
                    required
                  >
                    <option value="">Select Charges</option>
                    <option value="PAID">PAID</option>
                    <option value="FREE">FREE</option>
                  </select>
                  {errors.charges && <div className="invalid-feedback">{errors.charges}</div>}
                </div>

                <div className="col-md-4">
                  {form.charges === 'FREE' ? (
                    <div className="animate-slide-down">
                      <label htmlFor="free_option" className="form-label fw-semibold">
                        Free Category: <span className="text-danger">*</span>
                      </label>
                      <select
                        id="free_option"
                        name="free_option"
                        className={`form-select ${errors.freeOption ? 'is-invalid' : ''}`}
                        value={form.freeOption}
                        onChange={(e) => {
                          updateField('freeOption', e.target.value);
                        }}
                        disabled={chargeLocked}
                        required
                      >
                        <option value="">Select Type</option>
                        {FREE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {errors.freeOption && (
                        <div className="invalid-feedback">{errors.freeOption}</div>
                      )}
                    </div>
                  ) : (
                    <div className="pt-md-4">
                      <span className="text-muted small">
                        {form.charges === 'PAID'
                          ? `Server-verified ${form.tags === 'emergency' ? 'Emergency' : 'General'} OPD fee applies.`
                          : 'Choose PAID or FREE to calculate fee.'}
                      </span>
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
                      name="free_document_no"
                      maxLength={100}
                      className={`form-control ${errors.freeDocumentNo ? 'is-invalid' : ''}`}
                      placeholder={`Enter ${getFreeOptionLabel(form.freeOption)} number (optional)`}
                      value={form.freeDocumentNo}
                      onChange={(e) => updateField('freeDocumentNo', e.target.value)}
                      disabled={chargeLocked}
                    />
                    {errors.freeDocumentNo && (
                      <div className="invalid-feedback">{errors.freeDocumentNo}</div>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="d-flex justify-content-center flex-wrap gap-2 mt-4 pt-3 border-top">
                <button
                  type="button"
                  id="newEntryBtn"
                  className="btn btn-warning px-4"
                  onClick={handleNewPatient}
                >
                  <i className="bi bi-plus-circle me-1" />
                  New Patient
                </button>
                <button
                  type="submit"
                  id="submitBtn"
                  className="btn btn-success px-4"
                  disabled={saving || chargeLocked}
                >
                  <i className="bi bi-check2-circle me-1" />
                  {isReentryMode ? 'Save New OPD' : 'Save'}
                </button>
                <button
                  type="button"
                  id="pdfButton"
                  className="btn btn-info text-white px-4"
                  disabled={!savedRecordId || printing}
                  onClick={() => void handlePrintPdf()}
                >
                  <i className="bi bi-printer me-1" />
                  {printing ? 'Printing...' : 'Print PDF'}
                </button>
                {savedRecordId && (
                  <button
                    type="button"
                    className="btn btn-outline-primary px-3"
                    onClick={() => void handleDirectDownloadPdf()}
                  >
                    <i className="bi bi-file-earmark-pdf me-1" />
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
