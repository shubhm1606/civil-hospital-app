import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_PRICING_POLICY, type PricingPolicy } from '@hospital/shared';
import { apiRequest } from '../api/client';

interface EmergencyContextValue {
  emergency: 'yes' | 'no';
  themeMode: 'general' | 'emergency';
  modeTransition: 'general' | 'emergency' | null;
  pricing: PricingPolicy;
  loading: boolean;
  loaded: boolean;
  refreshEmergency: () => Promise<{ emergency: 'yes' | 'no'; pricing: PricingPolicy }>;
  setEmergencyMode: (mode: 'yes' | 'no') => Promise<'yes' | 'no'>;
  updatePricing: (policy: PricingPolicy) => Promise<PricingPolicy>;
  showPostLoginPrompt: boolean;
  setShowPostLoginPrompt: (show: boolean) => void;
}

const EmergencyContext = createContext<EmergencyContextValue | null>(null);

export function EmergencyProvider({ children }: { children: ReactNode }) {
  const [emergency, setEmergency] = useState<'yes' | 'no'>('no');
  const [modeTransition, setModeTransition] = useState<'general' | 'emergency' | null>(null);
  const [pricing, setPricing] = useState<PricingPolicy>({ ...DEFAULT_PRICING_POLICY });
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const loadedRef = useRef(false);
  const [showPostLoginPrompt, setShowPostLoginPrompt] = useState(false);
  const transitionTimerRef = useRef<number | null>(null);

  const themeMode: 'general' | 'emergency' = emergency === 'yes' ? 'emergency' : 'general';

  // Apply live theme attribute on <html> so the entire app switches seamlessly
  useEffect(() => {
    document.documentElement.setAttribute('data-opd-mode', themeMode);
    return () => {
      document.documentElement.removeAttribute('data-opd-mode');
    };
  }, [themeMode]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const triggerModeRipple = useCallback((nextMode: 'general' | 'emergency') => {
    setModeTransition(nextMode);
    if (transitionTimerRef.current) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      setModeTransition(null);
    }, 850);
  }, []);

  const refreshEmergency = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        status: true;
        data: { pricing: PricingPolicy; emergency: 'yes' | 'no' };
      }>('/settings/pricing');
      setEmergency((prev) => {
        if (loadedRef.current && prev !== res.data.emergency) {
          triggerModeRipple(res.data.emergency === 'yes' ? 'emergency' : 'general');
        }
        return res.data.emergency;
      });
      setPricing(res.data.pricing);
      loadedRef.current = true;
      setLoaded(true);
      return res.data;
    } finally {
      setLoading(false);
    }
  }, [triggerModeRipple]);

  const setEmergencyMode = useCallback(
    async (mode: 'yes' | 'no') => {
      const previous = emergency;
      const res = await apiRequest<{ status: true; emergency: 'yes' | 'no' }>('/emergency', {
        method: 'POST',
        body: JSON.stringify({ emergency: mode }),
      });
      setEmergency(res.emergency);
      loadedRef.current = true;
      setLoaded(true);
      if (res.emergency !== previous) {
        triggerModeRipple(res.emergency === 'yes' ? 'emergency' : 'general');
      }
      return res.emergency;
    },
    [emergency, triggerModeRipple]
  );

  const updatePricing = useCallback(async (policy: PricingPolicy) => {
    const res = await apiRequest<{ status: true; data: PricingPolicy }>('/settings/pricing', {
      method: 'PUT',
      body: JSON.stringify(policy),
    });
    setPricing(res.data);
    return res.data;
  }, []);

  const value = useMemo<EmergencyContextValue>(
    () => ({
      emergency,
      themeMode,
      modeTransition,
      pricing,
      loading,
      loaded,
      refreshEmergency,
      setEmergencyMode,
      updatePricing,
      showPostLoginPrompt,
      setShowPostLoginPrompt,
    }),
    [
      emergency,
      themeMode,
      modeTransition,
      pricing,
      loading,
      loaded,
      refreshEmergency,
      setEmergencyMode,
      updatePricing,
      showPostLoginPrompt,
    ]
  );

  return (
    <EmergencyContext.Provider value={value}>
      {children}
      {modeTransition && (
        <div
          key={modeTransition}
          className={`mode-switch-overlay ${
            modeTransition === 'emergency' ? 'to-emergency' : 'to-general'
          }`}
          aria-hidden="true"
        >
          <div className="mode-switch-toast">
            <i
              className={`bi ${
                modeTransition === 'emergency'
                  ? 'bi-exclamation-triangle-fill'
                  : 'bi-check-circle-fill'
              } fs-3`}
            />
            <div>
              <div className="fw-bold fs-5">
                {modeTransition === 'emergency' ? 'Emergency Mode Active' : 'General Mode Active'}
              </div>
              <div className="small opacity-90">
                {modeTransition === 'emergency'
                  ? 'High-alert crimson theme applied'
                  : 'Calm clinical teal-blue theme applied'}
              </div>
            </div>
          </div>
        </div>
      )}
    </EmergencyContext.Provider>
  );
}

export function useEmergency(): EmergencyContextValue {
  const ctx = useContext(EmergencyContext);
  if (!ctx) throw new Error('useEmergency must be used within EmergencyProvider');
  return ctx;
}
