import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface PreloaderProps {
  visible: boolean;
  label?: string;
  subtitle?: string;
}

/**
 * Full-viewport modern animated hospital loader.
 * Mounted via Portal on `document.body` so ancestor transforms/animations
 * (such as `.page-enter`) or sticky headers can never trap or clip it.
 */
export function Preloader({
  visible,
  label = 'Loading...',
  subtitle = 'Civil Hospital Management System',
}: PreloaderProps) {
  const [rendered, setRendered] = useState(visible);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      setExiting(false);
      return;
    }
    if (!rendered) return;
    setExiting(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setExiting(false);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [visible, rendered]);

  if (!rendered) return null;

  return createPortal(
    <div
      className={`hm-loader-overlay ${exiting ? 'is-exiting' : 'is-entering'}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="hm-loader-backdrop-glow" aria-hidden="true" />
      <div className="hm-loader-card">
        <div className="hm-loader-emblem" aria-hidden="true">
          <div className="hm-loader-halo" />
          <svg className="hm-loader-orbit-outer" viewBox="0 0 96 96" fill="none">
            <circle
              cx="48"
              cy="48"
              r="42"
              stroke="url(#hmLoaderGradA)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray="110 154"
            />
            <defs>
              <linearGradient id="hmLoaderGradA" x1="0" y1="0" x2="96" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="var(--hm-primary)" />
                <stop offset="100%" stopColor="var(--hm-accent-2)" />
              </linearGradient>
            </defs>
          </svg>
          <svg className="hm-loader-orbit-inner" viewBox="0 0 96 96" fill="none">
            <circle
              cx="48"
              cy="48"
              r="33"
              stroke="var(--hm-accent-2)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="58 150"
              strokeOpacity="0.65"
            />
          </svg>
          <div className="hm-loader-core">
            <svg className="hm-loader-ecg" viewBox="0 0 64 36" fill="none">
              <path
                className="hm-loader-ecg-track"
                d="M2 19 H17 L22 9 L29 29 L36 6 L42 24 L46 19 H62"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                className="hm-loader-ecg-pulse"
                d="M2 19 H17 L22 9 L29 29 L36 6 L42 24 L46 19 H62"
                stroke="url(#hmEcgGrad)"
                strokeWidth="3.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <defs>
                <linearGradient id="hmEcgGrad" x1="0" y1="0" x2="64" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="var(--hm-primary)" />
                  <stop offset="50%" stopColor="var(--hm-accent-2)" />
                  <stop offset="100%" stopColor="var(--hm-primary)" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>

        <div className="hm-loader-text">
          <div className="hm-loader-label">
            <span>{label}</span>
            <span className="hm-loader-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
          <div className="hm-loader-subtitle">{subtitle}</div>
        </div>

        <div className="hm-loader-progress" aria-hidden="true">
          <div className="hm-loader-progress-bar" />
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Compact modern dual-arc inline spinner for buttons and badges.
 */
export function InlineLoader({ size = 16, className = 'me-2' }: { size?: number; className?: string }) {
  return (
    <span
      className={`hm-inline-spinner ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

/**
 * Animated shimmer skeleton rows for server-side data tables (OPD / IPD list).
 */
export function TableSkeleton({ rows = 6, cols = 9 }: { rows?: number; cols?: number }) {
  const widths = ['48%', '72%', '86%', '64%', '78%', '56%', '68%', '60%', '52%', '44%'];
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={`sk-${rowIdx}`} className="hm-skeleton-row" aria-hidden="true">
          {Array.from({ length: cols }).map((__, colIdx) => {
            const w = widths[(rowIdx + colIdx) % widths.length];
            const isNarrow = colIdx === 0 || colIdx === cols - 1;
            return (
              <td key={`sk-${rowIdx}-${colIdx}`} className={isNarrow ? 'text-center' : ''}>
                <span
                  className="hm-skeleton-bar"
                  style={{
                    width: colIdx === 0 ? '28px' : colIdx === cols - 1 ? '64px' : w,
                    animationDelay: `${rowIdx * 55}ms`,
                  }}
                />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
