import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { AppPermission } from '@hospital/shared';
import { useAuth } from '../context/AuthContext';
import { Preloader } from './Preloader';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';

export function ProtectedRoute({
  children,
  adminOnly = false,
  permission,
  anyOf,
}: {
  children: ReactNode;
  adminOnly?: boolean;
  permission?: AppPermission;
  anyOf?: AppPermission[];
}) {
  const { user, loading, isAdmin, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Preloader visible label="Checking session..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (adminOnly && !isAdmin) {
    return <UnauthorizedPage />;
  }

  if (permission && !hasPermission(permission)) {
    return <UnauthorizedPage />;
  }

  if (anyOf && anyOf.length > 0 && !hasPermission(...anyOf)) {
    return <UnauthorizedPage />;
  }

  return <>{children}</>;
}
