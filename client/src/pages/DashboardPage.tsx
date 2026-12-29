import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardStatsDTO } from '@hospital/shared';
import { apiRequest } from '../api/client';
import { Preloader } from '../components/Preloader';
import { useAuth } from '../context/AuthContext';
import { useEmergency } from '../context/EmergencyContext';
import { useRealtimeEvent } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';

interface StatCardConfig {
  title: string;
  tag: string;
  value: number;
  isCurrency?: boolean;
  icon: string;
  iconClass: string;
  highlight?: boolean;
}

function useCountUp(target: number, duration = 650): number {
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (!Number.isFinite(target) || target === 0) {
      setDisplay(0);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(target);
      return;
    }

    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(target * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration]);

  return display;
}

function AnimatedMetricCard({ card, index }: { card: StatCardConfig; index: number }) {
  const animated = useCountUp(card.value);
  const formatted = card.isCurrency
    ? `₹${animated.toFixed(2)}`
    : Math.round(animated).toLocaleString('en-IN');

  return (
    <div className={card.highlight ? 'col-xxl-8 col-md-8 col-sm-12' : 'col-xxl-4 col-md-4 col-sm-6'}>
      <div
        className={`card info-card h-100 stagger-card stagger-${(index % 11) + 1} ${
          card.highlight ? 'revenue-highlight' : ''
        }`}
      >
        <div className="card-body d-flex flex-column justify-content-between">
          <div className="card-title">
            <span>{card.title}</span>
            <span className="metric-tag">{card.tag}</span>
          </div>
          <div className="d-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center gap-3">
              <div
                className={`card-icon d-flex align-items-center justify-content-center ${card.iconClass}`}
              >
                <i className={`bi ${card.icon}`} />
              </div>
              <div>
                <h6>{formatted}</h6>
                {card.highlight && (
                  <div className="small opacity-75 mt-1">Combined OPD + IPD revenue collected today</div>
                )}
              </div>
            </div>
            {card.highlight && (
              <div className="d-none d-sm-flex align-items-center gap-2 opacity-75 small">
                <i className="bi bi-graph-up-arrow fs-3" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStatsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user, hasPermission } = useAuth();
  const { emergency, setShowPostLoginPrompt } = useEmergency();
  const toast = useToast();

  const fetchStats = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<{ status: true; data: DashboardStatsDTO }>('/dashboard');
        setStats(res.data);
        setError('');
      } catch (err) {
        if (!silent) {
          const msg = (err as Error).message || 'Failed to load dashboard';
          setError(msg);
          toast.error(msg);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void fetchStats(false);
  }, [fetchStats]);

  const handleRealtime = useCallback(() => {
    void fetchStats(true);
  }, [fetchStats]);

  useRealtimeEvent(
    ['opd:created', 'opd:updated', 'ipd:created', 'emergency:changed'],
    handleRealtime
  );

  const cards: StatCardConfig[] = stats
    ? [
        {
          title: 'OPD',
          tag: 'FREE',
          value: stats.opdFreeCount,
          icon: 'bi-person-check',
          iconClass: 'bg-opd-free',
        },
        {
          title: 'OPD',
          tag: 'PAID',
          value: stats.opdPaidCount,
          icon: 'bi-currency-rupee',
          iconClass: 'bg-opd-paid',
        },
        {
          title: 'IPD',
          tag: 'FREE',
          value: stats.ipdFreeCount,
          icon: 'bi-hospital',
          iconClass: 'bg-ipd',
        },
        {
          title: 'IPD',
          tag: 'PAID',
          value: stats.ipdPaidCount,
          icon: 'bi-currency-rupee',
          iconClass: 'bg-ipd',
        },
        {
          title: 'General Medicine',
          tag: 'Today',
          value: stats.generalMedicineCount,
          icon: 'bi-heart-pulse',
          iconClass: 'bg-opd-free',
        },
        {
          title: 'ANC Checkup',
          tag: 'TODAY',
          value: stats.ancCheckupCount,
          icon: 'bi-gender-female',
          iconClass: 'bg-purple',
        },
        {
          title: 'RTA & Accident',
          tag: 'TODAY',
          value: stats.rtaAccidentCount,
          icon: 'bi-bandaid',
          iconClass: 'bg-rose',
        },
        {
          title: 'Poisoning',
          tag: 'TODAY',
          value: stats.poisoningCount,
          icon: 'bi-shield-exclamation',
          iconClass: 'bg-rose',
        },
        {
          title: 'Orthopedics',
          tag: 'TODAY',
          value: stats.orthopedicsCount,
          icon: 'bi-activity',
          iconClass: 'bg-opd-free',
        },
        {
          title: 'Anti Rabies',
          tag: 'TODAY',
          value: stats.antiRabiesCount,
          icon: 'bi-capsule',
          iconClass: 'bg-opd-paid',
        },
        {
          title: 'Total Amount',
          tag: 'TODAY',
          value: stats.totalAmount,
          isCurrency: true,
          icon: 'bi-wallet2',
          iconClass: 'bg-amount',
          highlight: true,
        },
      ]
    : [];

  const totalOpd = stats ? stats.opdFreeCount + stats.opdPaidCount : 0;
  const totalIpd = stats ? stats.ipdFreeCount + stats.ipdPaidCount : 0;

  return (
    <>
      <Preloader visible={loading} label="Loading dashboard..." />

      {/* Modern Hero Summary Banner */}
      <div className="dashboard-hero mb-4">
        <div className="row align-items-center g-3 position-relative" style={{ zIndex: 1 }}>
          <div className="col-xl-6 col-lg-5">
            <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
              {stats && (
                <span className="dashboard-hero-chip">
                  <i className="bi bi-calendar3 me-1" />
                  {stats.date} (IST)
                </span>
              )}
              <span className="dashboard-hero-chip">
                <i
                  className={`bi ${
                    emergency === 'yes' ? 'bi-exclamation-triangle-fill text-warning' : 'bi-check-circle-fill text-info'
                  } me-1`}
                />
                {emergency === 'yes' ? 'Emergency OPD' : 'General OPD'}
              </span>
            </div>
            <h2 className="fw-bold mb-1">Welcome back, {user?.name ?? 'User'}</h2>
            <p className="mb-0 opacity-75 small">
              Live Civil Hospital summary &bull; {totalOpd} OPD registrations and {totalIpd} IPD admissions today
            </p>
          </div>

          <div className="col-xl-6 col-lg-7 d-flex justify-content-lg-end flex-wrap gap-2">
            {hasPermission('opd_new') && (
              <Link to="/opd/new" className="hero-quick-btn text-nowrap">
                <i className="bi bi-plus-circle" />
                New OPD
              </Link>
            )}
            {hasPermission('ipd') && (
              <Link to="/ipd" className="hero-quick-btn text-nowrap">
                <i className="bi bi-hospital" />
                IPD Entry
              </Link>
            )}
            {hasPermission('opd_list') && (
              <Link to="/opd/list" className="hero-quick-btn text-nowrap">
                <i className="bi bi-table" />
                OPD List
              </Link>
            )}
            <button
              type="button"
              className="hero-quick-btn text-nowrap"
              onClick={() => setShowPostLoginPrompt(true)}
            >
              <i className="bi bi-sliders" />
              Mode
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger rounded-3" role="alert">
          {error}
        </div>
      )}

      <section className="section dashboard">
        <div className="row g-3 g-md-4">
          {cards.map((card, idx) => (
            <AnimatedMetricCard
              key={`${card.title}-${card.tag}`}
              card={card}
              index={idx}
            />
          ))}
        </div>
      </section>
    </>
  );
}
