import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders modal overlays directly into `document.body` so ancestor transforms,
 * animations, or sticky headers can never clip or trap a modal.
 */
export function ModalPortal({ children }: { children: ReactNode }) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return createPortal(children, document.body);
}
