import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { AppPermission } from '@hospital/shared';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { BrandingProvider } from './context/BrandingContext';
import { EmergencyProvider } from './context/EmergencyContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './layouts/AppShell';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DoctorsPage } from './pages/DoctorsPage';
import { IpdListPage } from './pages/IpdListPage';
import { IpdPage } from './pages/IpdPage';
import { IpdPrintPage } from './pages/IpdPrintPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OpdFormPage } from './pages/OpdFormPage';
import { OpdListPage } from './pages/OpdListPage';
import { OpdPrintPage } from './pages/OpdPrintPage';
import { OpdSearchPage } from './pages/OpdSearchPage';
import { ReportPage } from './pages/ReportPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';

function ProtectedLayout({
  children,
  adminOnly = false,
  permission,
  anyOf,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
  permission?: AppPermission;
  anyOf?: AppPermission[];
}) {
  return (
    <ProtectedRoute adminOnly={adminOnly} permission={permission} anyOf={anyOf}>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrandingProvider>
          <EmergencyProvider>
            <AuthProvider>
              <RealtimeProvider>
                <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/" element={<Navigate to="/home" replace />} />

                <Route
                  path="/home"
                  element={
                    <ProtectedLayout permission="dashboard">
                      <DashboardPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="/dashboard" element={<Navigate to="/home" replace />} />

                <Route
                  path="/opd/new"
                  element={
                    <ProtectedLayout permission="opd_new">
                      <OpdFormPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="/opd" element={<Navigate to="/opd/new" replace />} />

                <Route
                  path="/opd/reentry/:opdId"
                  element={
                    <ProtectedLayout permission="opd_reentry">
                      <OpdFormPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/reentry/:opdId"
                  element={
                    <ProtectedLayout permission="opd_reentry">
                      <OpdFormPage />
                    </ProtectedLayout>
                  }
                />

                <Route
                  path="/opd/search"
                  element={
                    <ProtectedLayout permission="opd_search">
                      <OpdSearchPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="/opdSearch" element={<Navigate to="/opd/search" replace />} />

                <Route
                  path="/opd/list"
                  element={
                    <ProtectedLayout permission="opd_list">
                      <OpdListPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="/listpage" element={<Navigate to="/opd/list" replace />} />

                <Route
                  path="/opd/:opdId/print"
                  element={
                    <ProtectedLayout anyOf={['opd_new', 'opd_search', 'opd_reentry', 'opd_list_print']}>
                      <OpdPrintPage />
                    </ProtectedLayout>
                  }
                />

                <Route
                  path="/ipd"
                  element={
                    <ProtectedLayout permission="ipd">
                      <IpdPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/ipd/list"
                  element={
                    <ProtectedLayout permission="ipd_list">
                      <IpdListPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/ipd/:ipdId/print"
                  element={
                    <ProtectedLayout anyOf={['ipd', 'ipd_list_print']}>
                      <IpdPrintPage />
                    </ProtectedLayout>
                  }
                />

                <Route
                  path="/report"
                  element={
                    <ProtectedLayout permission="report">
                      <ReportPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="/records" element={<Navigate to="/report" replace />} />

                <Route
                  path="/doctors"
                  element={
                    <ProtectedLayout adminOnly>
                      <DoctorsPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="/doctor" element={<Navigate to="/doctors" replace />} />

                <Route
                  path="/settings"
                  element={
                    <ProtectedLayout adminOnly>
                      <SettingsPage />
                    </ProtectedLayout>
                  }
                />

                <Route
                  path="/staff"
                  element={
                    <ProtectedLayout adminOnly>
                      <StaffPage />
                    </ProtectedLayout>
                  }
                />

                <Route
                  path="/audit-logs"
                  element={
                    <ProtectedLayout adminOnly>
                      <AuditLogsPage />
                    </ProtectedLayout>
                  }
                />

                <Route
                  path="*"
                  element={
                    <ProtectedLayout>
                      <NotFoundPage />
                    </ProtectedLayout>
                  }
                />
              </Routes>
              </BrowserRouter>
            </RealtimeProvider>
          </AuthProvider>
        </EmergencyProvider>
        </BrandingProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
export default App;
