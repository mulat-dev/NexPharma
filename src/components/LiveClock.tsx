import { useEffect, useState } from 'react';
import { Clock } from '@phosphor-icons/react';
import { formatElapsedDuration } from '../utils/format';

export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function LiveClock({ className = 'inline-flex' }: { className?: string }) {
  const now = useNow(1000);
  const dateLabel = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div
      className={`items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs font-medium text-light-on-surface tabular-nums whitespace-nowrap shrink-0 ${className}`}
      title={now.toLocaleString()}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
      </span>
      <span className="text-light-on-surface-variant">{dateLabel}</span>
      <span className="font-mono font-semibold">{timeLabel}</span>
    </div>
  );
}

const SHIFT_START_PREFIX = 'nexpharma_shift_start_';

export function recordShiftStart(shiftNumber: number, startedAtMs: number = Date.now()): void {
  try {
    window.localStorage.setItem(`${SHIFT_START_PREFIX}${shiftNumber}`, String(startedAtMs));
  } catch {
    // ignore storage errors
  }
}

export function getOrInitShiftStart(shiftNumber: number): number {
  const key = `${SHIFT_START_PREFIX}${shiftNumber}`;
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= Date.now()) {
      return parsed;
    }
    const now = Date.now();
    window.localStorage.setItem(key, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

export function LiveShiftTimer({
  shiftNumber,
  shiftOpen,
  className = '',
}: {
  shiftNumber: number;
  shiftOpen: boolean;
  className?: string;
}) {
  const now = useNow(1000);
  const [startedAt, setStartedAt] = useState<number>(() => getOrInitShiftStart(shiftNumber));

  useEffect(() => {
    if (shiftOpen) {
      setStartedAt(getOrInitShiftStart(shiftNumber));
    }
  }, [shiftNumber, shiftOpen]);

  if (!shiftOpen) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs text-light-on-surface-variant tabular-nums ${className}`}>
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Shift paused
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-mono font-semibold text-primary tabular-nums ${className}`}
      title="Elapsed time for active shift"
    >
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {formatElapsedDuration(now.getTime() - startedAt)}
    </span>
  );
}
