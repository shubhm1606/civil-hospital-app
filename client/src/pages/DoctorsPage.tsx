import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { doctorCreateSchema, type DoctorDTO } from '@hospital/shared';
import { ApiClientError, apiRequest } from '../api/client';
import { ModalPortal } from '../components/ModalPortal';
import { Preloader } from '../components/Preloader';
import { useRealtimeEvent } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { transliterateOfflineToHindi } from '../utils/transliterate';

interface DoctorFormState {
  nameEn: string;
  nameHi: string;
  mobile: string;
  isActive: boolean;
}

const EMPTY_DOC: DoctorFormState = {
  nameEn: '',
  nameHi: '',
  mobile: '',
  isActive: true,
};

export function DoctorsPage() {
  const toast = useToast();
  const [doctors, setDoctors] = useState<DoctorDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [viewDoc, setViewDoc] = useState<DoctorDTO | null>(null);
  const [editDoc, setEditDoc] = useState<DoctorDTO | null>(null);
  const [form, setForm] = useState<DoctorFormState>(EMPTY_DOC);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ status: true; data: DoctorDTO[] }>('/doctors');
      setDoctors(res.data);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load doctors');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadDoctors();
  }, [loadDoctors]);

  const handleDoctorRealtime = useCallback(() => {
    void loadDoctors();
  }, [loadDoctors]);

  useRealtimeEvent(['doctor:changed'], handleDoctorRealtime);

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return doctors;
    return doctors.filter(
      (d) =>
        d.nameEn.toLowerCase().includes(q) ||
        d.nameHi.toLowerCase().includes(q) ||
        d.mobile.includes(q)
    );
  }, [doctors, search]);

  const openAdd = () => {
    setForm(EMPTY_DOC);
    setErrors({});
    setAddOpen(true);
  };

  const openEdit = (doc: DoctorDTO) => {
    setEditDoc(doc);
    setForm({
      nameEn: doc.nameEn,
      nameHi: doc.nameHi,
      mobile: doc.mobile,
      isActive: doc.isActive,
    });
    setErrors({});
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = doctorCreateSchema.safeParse(form);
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
      if (editDoc) {
        await apiRequest(`/doctors/${editDoc.id}`, {
          method: 'PUT',
          body: JSON.stringify(parsed.data),
        });
        toast.success('Doctor updated successfully!');
        setEditDoc(null);
      } else {
        await apiRequest('/doctors', {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        });
        toast.success('Doctor added successfully!');
        setAddOpen(false);
      }
      await loadDoctors();
    } catch (err) {
      if (err instanceof ApiClientError && err.errors) {
        setErrors(err.errors);
      }
      toast.error((err as Error).message || 'Failed to save doctor');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (doc: DoctorDTO) => {
    if (!window.confirm(`Are you sure you want to delete ${doc.nameEn}?`)) return;
    setSaving(true);
    try {
      await apiRequest(`/doctors/${doc.id}`, { method: 'DELETE' });
      toast.success('Doctor deleted successfully!');
      await loadDoctors();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete doctor');
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    const header = 'S.No,Name (English),Name (Hindi),Mobile,Status\r\n';
    const body = filteredDoctors
      .map(
        (d, idx) =>
          `${idx + 1},"${d.nameEn.replaceAll('"', '""')}","${d.nameHi.replaceAll('"', '""')}","${d.mobile}",${d.isActive ? 'Active' : 'Inactive'}`
      )
      .join('\r\n');
    const blob = new Blob([`\uFEFF${header}${body}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Doctor-List.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const modalOpen = addOpen || Boolean(editDoc);

  return (
    <>
      <Preloader visible={loading || saving} label={saving ? 'Saving doctor...' : 'Loading doctors...'} />

      <div className="pagetitle">
        <h1>Doctor List</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item">
              <Link to="/home">Home</Link>
            </li>
            <li className="breadcrumb-item active">Doctor</li>
          </ol>
        </nav>
      </div>

      <section className="section dashboard">
        <div className="card shadow-sm border-0">
          <div className="card-body p-3 p-md-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div className="d-flex gap-2 flex-wrap">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={exportCsv}>
                  <i className="bi bi-file-earmark-spreadsheet me-1" />
                  CSV
                </button>
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => window.print()}>
                  <i className="bi bi-printer me-1" />
                  Print
                </button>
              </div>
              <div className="d-flex gap-2 align-items-center flex-wrap">
                <input
                  type="search"
                  className="form-control form-control-sm"
                  style={{ width: 220 }}
                  placeholder="Search doctor..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
                  <i className="bi bi-plus-circle me-1" />
                  Add Doctor
                </button>
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-bordered table-hover text-center align-middle table-modern mb-0">
                <thead>
                  <tr>
                    <th style={{ width: 65 }}>S.No</th>
                    <th>Doctor Name (EN)</th>
                    <th>Doctor Name (HI)</th>
                    <th>Mobile</th>
                    <th>Status</th>
                    <th style={{ width: 200 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDoctors.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-muted py-4">
                        No doctors found
                      </td>
                    </tr>
                  ) : (
                    filteredDoctors.map((doc, idx) => (
                      <tr key={doc.id}>
                        <td>{idx + 1}</td>
                        <td className="text-start fw-semibold">{doc.nameEn}</td>
                        <td className="text-start">{doc.nameHi || '—'}</td>
                        <td>{doc.mobile || '—'}</td>
                        <td>
                          {doc.isActive ? (
                            <span className="badge bg-success">Active</span>
                          ) : (
                            <span className="badge bg-danger">Inactive</span>
                          )}
                        </td>
                        <td>
                          <div className="d-inline-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-info btn-sm text-white"
                              onClick={() => setViewDoc(doc)}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="btn btn-warning btn-sm"
                              onClick={() => openEdit(doc)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => void handleDelete(doc)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <ModalPortal>
        <div className="modal-backdrop-custom" role="dialog" aria-modal="true">
          <div className="modal-dialog-custom card shadow-lg border-0 overflow-hidden">
            <div className="card-modern-header d-flex justify-content-between align-items-center px-4 py-3">
              <h5 className="mb-0 fw-bold text-white">{editDoc ? 'Edit Doctor' : 'Add Doctor'}</h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Close"
                onClick={() => {
                  setAddOpen(false);
                  setEditDoc(null);
                }}
              />
            </div>
            <form onSubmit={(e) => void handleSave(e)} noValidate>
              <div className="card-body">
                <div className="mb-3">
                  <label htmlFor="doc_name_en" className="form-label fw-semibold">
                    Doctor Name (English) <span className="text-danger">*</span>
                  </label>
                  <input
                    id="doc_name_en"
                    type="text"
                    className={`form-control ${errors.nameEn ? 'is-invalid' : ''}`}
                    value={form.nameEn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        nameEn: val,
                        nameHi: transliterateOfflineToHindi(val),
                      }));
                    }}
                    required
                  />
                  {errors.nameEn && <div className="invalid-feedback">{errors.nameEn}</div>}
                </div>

                <div className="mb-3">
                  <label htmlFor="doc_name_hi" className="form-label fw-semibold">
                    Doctor Name (Hindi) <small className="text-muted">(optional)</small>
                  </label>
                  <input
                    id="doc_name_hi"
                    type="text"
                    className="form-control"
                    value={form.nameHi}
                    onChange={(e) => setForm((prev) => ({ ...prev, nameHi: e.target.value }))}
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="doc_mobile" className="form-label fw-semibold">
                    Mobile <span className="text-danger">*</span>
                  </label>
                  <input
                    id="doc_mobile"
                    type="tel"
                    maxLength={10}
                    className={`form-control ${errors.mobile ? 'is-invalid' : ''}`}
                    value={form.mobile}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, mobile: e.target.value.replace(/\D/g, '') }))
                    }
                    required
                  />
                  {errors.mobile && <div className="invalid-feedback">{errors.mobile}</div>}
                </div>

                <div className="form-check">
                  <input
                    id="doc_active"
                    type="checkbox"
                    className="form-check-input"
                    checked={form.isActive}
                    onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  />
                  <label htmlFor="doc_active" className="form-check-label fw-medium">
                    Active
                  </label>
                </div>
              </div>
              <div className="card-footer bg-white d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setAddOpen(false);
                    setEditDoc(null);
                  }}
                >
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {editDoc ? 'Update Doctor' : 'Save Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* View Modal */}
      {viewDoc && (
        <ModalPortal>
        <div className="modal-backdrop-custom" role="dialog" aria-modal="true">
          <div className="modal-dialog-custom card shadow-lg border-0 overflow-hidden">
            <div className="card-modern-header d-flex justify-content-between align-items-center px-4 py-3">
              <h5 className="mb-0 fw-bold text-white">View Doctor</h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Close"
                onClick={() => setViewDoc(null)}
              />
            </div>
            <div className="card-body">
              <div className="mb-3">
                <label className="form-label fw-semibold">Name (English)</label>
                <input type="text" className="form-control" value={viewDoc.nameEn} readOnly />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Name (Hindi)</label>
                <input type="text" className="form-control" value={viewDoc.nameHi} readOnly />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Mobile Number</label>
                <input type="text" className="form-control" value={viewDoc.mobile} readOnly />
              </div>
              <div className="mb-0">
                <label className="form-label fw-semibold">Status</label>
                <input
                  type="text"
                  className="form-control"
                  value={viewDoc.isActive ? 'Active' : 'Inactive'}
                  readOnly
                />
              </div>
            </div>
            <div className="card-footer bg-white d-flex justify-content-end">
              <button type="button" className="btn btn-secondary" onClick={() => setViewDoc(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </>
  );
}
