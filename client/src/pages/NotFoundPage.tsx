import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="py-5 text-center">
      <div className="card shadow-sm border-0 mx-auto" style={{ maxWidth: 480 }}>
        <div className="card-body py-5">
          <h1 className="display-4 fw-bold text-primary">404</h1>
          <h4 className="mb-3">Page Not Found</h4>
          <p className="text-muted">The requested route does not exist.</p>
          <Link to="/home" className="btn btn-primary">
            Go to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
