import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface CustomModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  maxWidth?: number;
  className?: string;
}

/**
 * Custom animated modal & mobile bottom-sheet built with Framer Motion.
 * Renders a centered dialog on desktop and a smooth slide-up sheet on mobile.
 */
export function CustomModal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = 520,
  className = '',
}: CustomModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="custom-modal-root"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            className="custom-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            className={`custom-modal-panel ${className}`.trim()}
            style={{ maxWidth }}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', damping: 28, stiffness: 360 }}
          >
            <div className="custom-modal-handle" aria-hidden="true" />
            <div className="custom-modal-header">
              <div className="custom-modal-titles">
                {title && <h2 className="custom-modal-title">{title}</h2>}
                {description && <p className="custom-modal-description">{description}</p>}
              </div>
              <button
                type="button"
                className="custom-modal-close"
                onClick={onClose}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>
            <div className="custom-modal-body">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
