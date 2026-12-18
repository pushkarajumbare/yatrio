import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { drawerVariants, modalOverlayVariants } from '../../lib/motion.js';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  children,
}) => {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center">
          {/* Overlay */}
          <motion.div
            variants={modalOverlayVariants}
            initial="closed"
            animate="open"
            exit="closed"
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Bottom Sheet Container */}
          <motion.div
            role="dialog"
            aria-modal="true"
            variants={drawerVariants}
            initial="closed"
            animate="open"
            exit="closed"
            className="relative w-full max-h-[85vh] sm:max-w-lg bg-surface border-t sm:border border-border rounded-t-3xl sm:rounded-3xl p-6 shadow-elevation-lg z-10 overflow-y-auto space-y-4"
          >
            {/* Grab handle */}
            <div className="w-12 h-1.5 bg-border rounded-full mx-auto -mt-1 mb-3 sm:hidden" />

            <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
              {title && (
                <h3 className="text-lg font-bold font-display text-text">
                  {title}
                </h3>
              )}
              <button
                onClick={onClose}
                className="p-1.5 rounded-full text-text-muted hover:text-text hover:bg-surface-2 transition-colors ml-auto"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
