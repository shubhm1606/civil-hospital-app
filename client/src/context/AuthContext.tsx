import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AppPermission, AuthUser, LoginInput } from '@hospital/shared';
import { apiRequest, setCsrfToken } from '../api/client';
import { useEmergency } from './EmergencyContext';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isAdmin: boolean;
  hasPermission: (...perms: AppPermission[]) => boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const { refreshEmergency, setShowPostLoginPrompt } = useEmergency();

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiRequest<{ status: true; user: AuthUser; csrfToken?: string }>(
        '/auth/me'
      );
      if (res.csrfToken) setCsrfToken(res.csrfToken);
      setUser(res.user);
      await refreshEmergency().catch(() => undefined);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshEmergency]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  // Live-refresh own permissions when admin updates staff permissions over SSE
  useEffect(() => {
    const listener = (event: Event) => {
      const custom = event as CustomEvent<{ type?: string }>;
      if (custom.detail?.type === 'staff:changed') {
        void refreshSession();
      }
    };
    window.addEventListener('hospital:realtime', listener);
    return () => window.removeEventListener('hospital:realtime', listener);
  }, [refreshSession]);

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await apiRequest<{
        status: true;
        user: AuthUser;
        csrfToken?: string;
        showEmergencyPrompt?: boolean;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (res.csrfToken) setCsrfToken(res.csrfToken);
      setUser(res.user);
      await refreshEmergency().catch(() => undefined);
      if (res.showEmergencyPrompt) {
        setShowPostLoginPrompt(true);
      }
      return res.user;
    },
    [refreshEmergency, setShowPostLoginPrompt]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setUser(null);
    setCsrfToken(null);
    setShowPostLoginPrompt(false);
  }, [setShowPostLoginPrompt]);

  const hasPermission = useCallback(
    (...perms: AppPermission[]) => {
      if (!user) return false;
      if (user.role === 'admin') return true;
      if (!Array.isArray(user.permissions)) return false;
      return perms.some((p) => user.permissions.includes(p));
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAdmin: user?.role === 'admin',
      hasPermission,
      login,
      logout,
      refreshSession,
    }),
    [user, loading, hasPermission, login, logout, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
