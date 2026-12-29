import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './context/AuthContext';
import { EmergencyProvider } from './context/EmergencyContext';
import { ToastProvider } from './context/ToastContext';
import { LoginPage } from './pages/LoginPage';
import { OpdFormPage } from './pages/OpdFormPage';

function renderWithProviders(ui: React.ReactElement, initialRoute = '/') {
  return render(
    <ToastProvider>
      <EmergencyProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
        </AuthProvider>
      </EmergencyProvider>
    </ToastProvider>
  );
}

describe('Hospital React UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Civil Hospital login shell with email, password, and remember me', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: false, message: 'Unauth' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderWithProviders(<LoginPage />, '/login');

    expect(await screen.findByText('Civil Hospital')).toBeInTheDocument();
    expect(screen.getByText('Administrator Login')).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Remember Me/i)).toBeInTheDocument();
  });

  it('switches OPD charges cleanly between PAID (₹10) and FREE (₹0 + category dropdown)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/auth/me')) {
        return new Response(
          JSON.stringify({
            status: true,
            user: { id: 1, name: 'Admin', email: 'a@b.c', role: 'admin' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/settings/pricing')) {
        return new Response(
          JSON.stringify({
            status: true,
            data: {
              emergency: 'no',
              pricing: {
                opdGeneralPaidAmount: 10,
                opdEmergencyPaidAmount: 30,
                ipdPaidAmount: 30,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/opd/preview')) {
        return new Response(
          JSON.stringify({
            status: true,
            data: {
              serialnumber: 12,
              opdnumber: 1205,
              date: '2026-12-28',
              time: '11:00:00 AM',
              time24: '11:00:00',
              emergency: 'no',
              pricing: {
                opdGeneralPaidAmount: 10,
                opdEmergencyPaidAmount: 30,
                ipdPaidAmount: 30,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    });

    renderWithProviders(
      <Routes>
        <Route path="/opd/new" element={<OpdFormPage />} />
      </Routes>,
      '/opd/new'
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/OPD ID/i)).toHaveValue('1205');
    });

    // Print PDF disabled until saved
    expect(screen.getByRole('button', { name: /Print PDF/i })).toBeDisabled();

    // Select PAID -> ₹10.00, no free_option dropdown
    fireEvent.change(screen.getByLabelText(/Charges:/i), { target: { value: 'PAID' } });
    expect(screen.getByLabelText(/Charge Amount/i)).toHaveValue('10.00');
    expect(screen.queryByLabelText(/Free Category/i)).not.toBeInTheDocument();

    // Switch to FREE -> ₹0.00, free_option dropdown appears
    fireEvent.change(screen.getByLabelText(/Charges:/i), { target: { value: 'FREE' } });
    expect(screen.getByLabelText(/Charge Amount/i)).toHaveValue('0.00');
    expect(screen.getByLabelText(/Free Category/i)).toBeInTheDocument();
  });
});
