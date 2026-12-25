import React from 'react';
import {
  Warning as AlertTriangle,
  CheckCircle as CheckCircle2,
  Clock,
  Info,
  Truck,
  Prohibit as Ban,
  Package,
  TrendUp as TrendingUp,
  TrendDown as TrendingDown,
  Minus,
  X,
} from '@phosphor-icons/react';

export type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
  icon?:
    | 'warning'
    | 'clock'
    | 'check'
    | 'truck'
    | 'ban'
    | 'package'
    | 'info'
    | 'up'
    | 'down'
    | 'flat';
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'bg-primary-container text-on-primary-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
  info: 'bg-info-container text-on-info-container',
  neutral: 'bg-light-surface-container text-light-on-surface-variant',
};

export function StatusBadge({ variant, label, icon }: StatusBadgeProps) {
  const IconComp =
    icon === 'warning'
      ? AlertTriangle
      : icon === 'clock'
      ? Clock
      : icon === 'check'
      ? CheckCircle2
      : icon === 'truck'
      ? Truck
      : icon === 'ban'
      ? Ban
      : icon === 'package'
      ? Package
      : icon === 'info'
      ? Info
      : icon === 'up'
      ? TrendingUp
      : icon === 'down'
      ? TrendingDown
      : icon === 'flat'
      ? Minus
      : null;

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums ${VARIANT_CLASSES[variant]}`}
    >
      {IconComp ? <IconComp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{label}</span>
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#172B27]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxWidth} bg-light-surface border border-light-outline-variant rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]`}>
        <div className="px-6 py-4 border-b border-light-outline-variant flex items-start justify-between gap-4 shrink-0">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 className="text-lg font-semibold text-light-on-surface">{title}</h2>
            {subtitle ? <p className="text-xs text-light-on-surface-variant">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors shrink-0"
          >
            <X className="w-4 h-4" weight="bold" aria-hidden="true" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
