import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getApiUrl } from '../api/client';
import { useAuth } from './AuthContext';
import { useEmergency } from './EmergencyContext';
import { useToast } from './ToastContext';

export interface OnlineStaffMember {
  userId: number;
  name: string;
  role: 'admin' | 'user';
  connections: number;
}

export interface HospitalRealtimeEventDetail {
  type:
    | 'emergency:changed'
    | 'pricing:changed'
    | 'opd:created'
    | 'opd:updated'
    | 'ipd:created'
    | 'doctor:changed'
    | 'staff:changed';
  payload: Record<string, unknown>;
}

interface RealtimeContextValue {
  connected: boolean;
  onlineCount: number;
  onlineStaff: OnlineStaffMember[];
}

const RealtimeContext = createContext<RealtimeContextValue>({
  connected: false,
  onlineCount: 0,
  onlineStaff: [],
});

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { refreshEmergency } = useEmergency();
  const toast = useToast();

  const [connected, setConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [onlineStaff, setOnlineStaff] = useState<OnlineStaffMember[]>([]);

  useEffect(() => {
    if (!user) {
      setConnected(false);
      setOnlineCount(0);
      setOnlineStaff([]);
      return;
    }

    if (typeof EventSource === 'undefined') {
      return;
    }

    const es = new EventSource(getApiUrl('/events'), { withCredentials: true });

    const emitLocal = (
      type: HospitalRealtimeEventDetail['type'],
      payload: Record<string, unknown>
    ) => {
      window.dispatchEvent(
        new CustomEvent<HospitalRealtimeEventDetail>('hospital:realtime', {
          detail: { type, payload },
        })
      );
    };

    const parseJson = (e: MessageEvent<string>): Record<string, unknown> => {
      try {
        return JSON.parse(e.data) as Record<string, unknown>;
      } catch {
        return {};
      }
    };

    const handlePresence = (e: MessageEvent<string>) => {
      const data = parseJson(e);
      if (typeof data.onlineCount === 'number') {
        setOnlineCount(data.onlineCount);
      }
      if (Array.isArray(data.staff)) {
        setOnlineStaff(data.staff as OnlineStaffMember[]);
      }
    };

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    es.addEventListener('connected', handlePresence);
    es.addEventListener('presence:updated', handlePresence);

    es.addEventListener('emergency:changed', (e) => {
      const data = parseJson(e as MessageEvent<string>);
      void refreshEmergency().catch(() => undefined);
      const next = data.emergency === 'yes' ? 'Emergency' : 'General';
      const by = typeof data.updatedBy === 'string' ? data.updatedBy : 'Another staff';
      if (by !== user.name) {
        toast.info(`${by} switched OPD mode to ${next}`);
      }
      emitLocal('emergency:changed', data);
    });

    es.addEventListener('pricing:changed', (e) => {
      const data = parseJson(e as MessageEvent<string>);
      void refreshEmergency().catch(() => undefined);
      emitLocal('pricing:changed', data);
    });

    es.addEventListener('opd:created', (e) => {
      emitLocal('opd:created', parseJson(e as MessageEvent<string>));
    });

    es.addEventListener('opd:updated', (e) => {
      emitLocal('opd:updated', parseJson(e as MessageEvent<string>));
    });

    es.addEventListener('ipd:created', (e) => {
      emitLocal('ipd:created', parseJson(e as MessageEvent<string>));
    });

    es.addEventListener('doctor:changed', (e) => {
      emitLocal('doctor:changed', parseJson(e as MessageEvent<string>));
    });

    es.addEventListener('staff:changed', (e) => {
      emitLocal('staff:changed', parseJson(e as MessageEvent<string>));
    });

    return () => {
      es.close();
      setConnected(false);
    };
  }, [user, refreshEmergency, toast]);

  const value = useMemo(
    () => ({ connected, onlineCount, onlineStaff }),
    [connected, onlineCount, onlineStaff]
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  return useContext(RealtimeContext);
}

/**
 * Subscribe to live server broadcasts without re-subscribing unnecessarily.
 */
export function useRealtimeEvent(
  types: HospitalRealtimeEventDetail['type'][],
  handler: (detail: HospitalRealtimeEventDetail) => void
) {
  useEffect(() => {
    const listener = (event: Event) => {
      const custom = event as CustomEvent<HospitalRealtimeEventDetail>;
      if (types.includes(custom.detail.type)) {
        handler(custom.detail);
      }
    };
    window.addEventListener('hospital:realtime', listener);
    return () => window.removeEventListener('hospital:realtime', listener);
  }, [types, handler]);
}
