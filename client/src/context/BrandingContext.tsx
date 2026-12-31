import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { HOSPITAL_INFO, type HospitalBrandingDTO } from '@hospital/shared';
import { apiRequest } from '../api/client';

const DEFAULT_BRANDING: HospitalBrandingDTO = {
  brandTitle: HOSPITAL_INFO.brandTitle,
  committeeHindi: HOSPITAL_INFO.committeeHindi,
  nameHindi: HOSPITAL_INFO.nameHindi,
  addressHindi: HOSPITAL_INFO.addressHindi,
  englishName: HOSPITAL_INFO.englishName,
  englishDistrict: HOSPITAL_INFO.englishDistrict,
  registrationSuffix: HOSPITAL_INFO.registrationSuffix,
  validityNote: HOSPITAL_INFO.validityNote,
  opdTimings: HOSPITAL_INFO.opdTimings,
  ipdFooterHindi: HOSPITAL_INFO.ipdFooterHindi,
  emergencyCallNo: HOSPITAL_INFO.emergencyCallNo,
  leftLogo: '/img/hospitalLogo.png',
  rightLogo: '/img/second_logo.jpeg',
  hasCustomLeftLogo: false,
  hasCustomRightLogo: false,
};

interface BrandingContextValue {
  branding: HospitalBrandingDTO;
  refreshBranding: () => Promise<HospitalBrandingDTO>;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  refreshBranding: async () => DEFAULT_BRANDING,
});

function updateDocumentMeta(b: HospitalBrandingDTO) {
  document.title = `${b.brandTitle} — ${b.englishName || 'HMS'}`;
  if (b.leftLogo && b.hasCustomLeftLogo) {
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = b.leftLogo;
  }
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<HospitalBrandingDTO>(DEFAULT_BRANDING);

  const refreshBranding = useCallback(async (): Promise<HospitalBrandingDTO> => {
    try {
      const res = await apiRequest<{ status: true; data: HospitalBrandingDTO }>(
        '/settings/branding/public'
      );
      if (res?.data) {
        setBranding(res.data);
        updateDocumentMeta(res.data);
        return res.data;
      }
    } catch {
      // Fallback gracefully to default branding
    }
    return DEFAULT_BRANDING;
  }, []);

  useEffect(() => {
    void refreshBranding();
  }, [refreshBranding]);

  // Listen for live branding updates broadcast via SSE
  useEffect(() => {
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: string; payload?: { source?: string } }>).detail;
      if (
        detail?.type === 'pricing:changed' &&
        (detail.payload?.source === 'branding' || detail.payload?.source === 'branding-reset')
      ) {
        void refreshBranding();
      }
    };
    window.addEventListener('hospital:realtime', onRealtime);
    return () => window.removeEventListener('hospital:realtime', onRealtime);
  }, [refreshBranding]);

  const value = useMemo(() => ({ branding, refreshBranding }), [branding, refreshBranding]);

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function useBranding(): BrandingContextValue {
  return useContext(BrandingContext);
}
