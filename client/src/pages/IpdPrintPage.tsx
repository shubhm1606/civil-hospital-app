import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getApiUrl } from '../api/client';
import { Preloader } from '../components/Preloader';

export function IpdPrintPage() {
  const { ipdId } = useParams<{ ipdId: string }>();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ipdId) return;
    let active = true;
    setLoading(true);
    setError('');

    fetch(getApiUrl(`/ipd/${encodeURIComponent(ipdId)}/print-html`), {
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(res.status === 404 ? `IPD #${ipdId} not found.` : 'Failed to load IPD slip.');
        }
        return res.text();
      })
      .then((content) => {
        if (active) setHtml(content);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [ipdId]);

  const handleBrowserPrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.onafterprint = () => {
        window.setTimeout(() => {
          window.close();
        }, 200);
      };
      win.focus();
      win.print();
    }
  };

  return (
    <>
      <Preloader visible={loading} label="Loading IPD slip..." />
      <div className="pagetitle d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1>IPD Slip #{ipdId}</h1>
          <nav>
            <ol className="breadcrumb">
              <li className="breadcrumb-item">
                <Link to="/home">Home</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/ipd">IPD</Link>
              </li>
              <li className="breadcrumb-item active">Print</li>
            </ol>
          </nav>
        </div>

        {!error && !loading && (
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleBrowserPrint}
            >
              <i className="bi bi-printer me-1" />
              Print Slip
            </button>
            <a
              className="btn btn-success"
              href={getApiUrl(`/ipd/${encodeURIComponent(ipdId ?? '')}/pdf?download=1`)}
              target="_blank"
              rel="noreferrer"
            >
              <i className="bi bi-file-earmark-pdf me-1" />
              Download PDF
            </a>
          </div>
        )}
      </div>

      {error ? (
        <div className="alert alert-danger">{error}</div>
      ) : (
        <div className="card shadow-sm border-0">
          <div className="card-body p-2">
            <iframe
              ref={iframeRef}
              title={`IPD Slip ${ipdId}`}
              srcDoc={html}
              style={{ width: '100%', minHeight: 1120, border: '1px solid #dee2e6', borderRadius: 6 }}
            />
          </div>
        </div>
      )}
    </>
  );
}
