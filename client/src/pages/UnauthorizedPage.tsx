import { Link } from 'react-router-dom';

export function UnauthorizedPage() {
  return (
    <div className="py-5 text-center">
      <div className="card shadow-sm border-0 mx-auto" style={{ maxWidth: 480 }}>
        <div className="card-body py-5">
          <i className="bi bi-shield-x text-danger" style={{ fontSize: '3.5rem' }} />
          <h3 className="mt-3 fw-bold">Access Denied</h3>
          <p className="text-muted">
            You do not have administrator permissions to access this page.
          </p>
          <Link to="/home" className="btn btn-primary">
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
