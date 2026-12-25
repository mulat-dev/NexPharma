import type { Batch, BatchStatus, PharmacySettings } from '../types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getNowTimestamp(now: Date = new Date()): string {
  return `${getTodayIso(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function formatElapsedDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
}

export const TODAY_ISO = getTodayIso();

type CurrencyCode = PharmacySettings['currency'];

export function formatCurrency(amount: number, currency: CurrencyCode = 'ETB'): string {
  const symbol = currency === 'ETB' ? 'Br ' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function currencySymbol(currency: CurrencyCode = 'ETB'): string {
  return currency === 'ETB' ? 'Br' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
}

export function daysUntil(dateIso: string, fromIso: string = getTodayIso()): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = dateIso.split('-').map(Number);
  const from = Date.UTC(fy, fm - 1, fd);
  const to = Date.UTC(ty, tm - 1, td);
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
}

export function getBatchAvailable(batch: Batch): number {
  if (batch.quarantined) return 0;
  if (daysUntil(batch.expiryDate) < 0) return 0;
  return Math.max(0, batch.physical - batch.reserved);
}

export function getBatchStatus(batch: Batch, expiryWindowDays = 60): BatchStatus {
  if (batch.quarantined) return 'Quarantined';
  const days = daysUntil(batch.expiryDate);
  if (days < 0) return 'Expired';
  if (days <= expiryWindowDays) return 'Expiring';
  const avail = Math.max(0, batch.physical - batch.reserved);
  if (avail <= batch.reorderThreshold) return 'Low Stock';
  return 'Eligible';
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (value: string | number) => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
