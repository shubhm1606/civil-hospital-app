import { useEffect, useState, type FormEvent } from 'react';
import { useEmergency } from '../context/EmergencyContext';
import { useToast } from '../context/ToastContext';

export function EmergencyModal() {
  const { emergency, pricing, showPostLoginPrompt, setShowPostLoginPrompt, setEmergencyMode } =
    useEmergency();
  const [selected, setSelected] = useState<'yes' | 'no'>(emergency);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    setSelected(emergency);
  }, [emergency, showPostLoginPrompt]);

  if (!showPostLoginPrompt) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setEmergencyMode(selected);
      toast.success(
        selected === 'yes'
          ? 'Emergency OPD mode activated'
          : 'General OPD mode activated'
      );
      setShowPostLoginPrompt(false);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to update emergency status');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop-custom"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
      onClick={() => !saving && setShowPostLoginPrompt(false)}
    >
      <div
        className="modal-dialog-custom card shadow-lg border-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-modern-header d-flex justify-content-between align-items-center px-4 py-3">
          <div>
            <h5 className="mb-0 fw-bold text-white" id="emergency-modal-title">
              <i className="bi bi-broadcast me-2" />
              Welcome Back — OPD Working Mode
            </h5>
            <div className="small opacity-75">Select today&apos;s active OPD mode</div>
          </div>
          <button
            type="button"
            className="btn-close btn-close-white"
            aria-label="Close"
            onClick={() => setShowPostLoginPrompt(false)}
          />
        </div>
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="card-body p-4">
            <p className="fw-semibold text-dark mb-3">Today Any Emergency?</p>
            <div className="d-flex flex-column gap-3">
              <label
                htmlFor="modalEmergencyNo"
                className={`emergency-option-card d-flex align-items-center gap-3 mb-0 ${
                  selected === 'no' ? 'selected-general' : ''
                }`}
              >
                <input
                  className="form-check-input mt-0"
                  type="radio"
                  name="emergency"
                  id="modalEmergencyNo"
                  value="no"
                  checked={selected === 'no'}
                  onChange={() => setSelected('no')}
                />
                <div className="flex-grow-1">
                  <div className="fw-bold text-dark">
                    <i className="bi bi-check-circle-fill text-success me-2" />
                    No — General OPD Working
                  </div>
                  <div className="small text-muted">
                    Standard PAID fee: ₹{pricing.opdGeneralPaidAmount.toFixed(2)}
                  </div>
                </div>
              </label>

              <label
                htmlFor="modalEmergencyYes"
                className={`emergency-option-card d-flex align-items-center gap-3 mb-0 ${
                  selected === 'yes' ? 'selected-emergency' : ''
                }`}
              >
                <input
                  className="form-check-input mt-0"
                  type="radio"
                  name="emergency"
                  id="modalEmergencyYes"
                  value="yes"
                  checked={selected === 'yes'}
                  onChange={() => setSelected('yes')}
                />
                <div className="flex-grow-1">
                  <div className="fw-bold text-dark">
                    <i className="bi bi-exclamation-triangle-fill text-danger me-2" />
                    Yes — Emergency OPD Working
                  </div>
                  <div className="small text-muted">
                    Emergency PAID fee: ₹{pricing.opdEmergencyPaidAmount.toFixed(2)}
                  </div>
                </div>
              </label>
            </div>
          </div>
          <div className="card-footer bg-light border-0 px-4 py-3 d-flex justify-content-end gap-2">
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setShowPostLoginPrompt(false)}
              disabled={saving}
            >
              Close
            </button>
            <button type="submit" className="btn btn-primary px-4" disabled={saving}>
              {saving ? 'Saving...' : 'Apply Mode'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
