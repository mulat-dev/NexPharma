import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

/** Emerald banknote + stacked coins (Today's Sales / Revenue) */
export function CashCoinsIcon({ className = '', size = 34 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="4" y="9" width="26" height="17" rx="2.5" stroke="#087F65" strokeWidth="1.9" />
      <circle cx="17" cy="17.5" r="3.6" stroke="#087F65" strokeWidth="1.7" />
      <circle cx="9.2" cy="13.8" r="1" fill="#087F65" />
      <circle cx="24.8" cy="21.2" r="1" fill="#087F65" />
      {/* Coin stack overlapping bottom-right */}
      <ellipse cx="29" cy="21.5" rx="6.5" ry="2.6" fill="#FFFFFF" stroke="#087F65" strokeWidth="1.8" />
      <path d="M22.5 21.5V25.5C22.5 26.9 25.4 28.1 29 28.1C32.6 28.1 35.5 26.9 35.5 25.5V21.5" stroke="#087F65" strokeWidth="1.8" fill="#FFFFFF" />
      <path d="M22.5 25.5V29.5C22.5 30.9 25.4 32.1 29 32.1C32.6 32.1 35.5 30.9 35.5 29.5V25.5" stroke="#087F65" strokeWidth="1.8" fill="#FFFFFF" />
    </svg>
  );
}

/** Slate banknote + coins variant for section headers */
export function CashCoinsMutedIcon({ className = '', size = 28 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="4" y="9" width="26" height="17" rx="2.5" stroke="#4F6660" strokeWidth="1.9" />
      <circle cx="17" cy="17.5" r="3.6" stroke="#4F6660" strokeWidth="1.7" />
      <circle cx="9.2" cy="13.8" r="1" fill="#4F6660" />
      <ellipse cx="29" cy="21.5" rx="6.5" ry="2.6" fill="#FFFFFF" stroke="#4F6660" strokeWidth="1.8" />
      <path d="M22.5 21.5V25.5C22.5 26.9 25.4 28.1 29 28.1C32.6 28.1 35.5 26.9 35.5 25.5V21.5" stroke="#4F6660" strokeWidth="1.8" fill="#FFFFFF" />
      <path d="M22.5 25.5V29.5C22.5 30.9 25.4 32.1 29 32.1C32.6 32.1 35.5 30.9 35.5 29.5V25.5" stroke="#4F6660" strokeWidth="1.8" fill="#FFFFFF" />
    </svg>
  );
}

/** Sage bars + upward arrow + percent (Monthly Gross Profit) */
export function ProfitTrendIcon({ className = '', size = 34 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M6 19.5L15 12L22 16L32 7" stroke="#5D8678" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26.5 7H32V12.5" stroke="#5D8678" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="6" y="26" width="5.5" height="8" rx="1" stroke="#5D8678" strokeWidth="1.7" />
      <rect x="14.5" y="21" width="5.5" height="13" rx="1" stroke="#5D8678" strokeWidth="1.7" />
      <rect x="23" y="17" width="5.5" height="17" rx="1" stroke="#5D8678" strokeWidth="1.7" fill="#EAF4F0" />
      <path d="M30.5 30L35.5 24" stroke="#087F65" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="30.8" cy="24.5" r="1.4" stroke="#087F65" strokeWidth="1.4" />
      <circle cx="35.2" cy="29.5" r="1.4" stroke="#087F65" strokeWidth="1.4" />
    </svg>
  );
}

/** Teal warehouse shelves + stacked crates (Eligible Stock Value) */
export function WarehouseStockIcon({ className = '', size = 34 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M6 14V34M34 14V34M6 14L20 7L34 14" stroke="#2D7D74" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="6" y1="22.5" x2="34" y2="22.5" stroke="#2D7D74" strokeWidth="1.6" />
      <line x1="6" y1="33.5" x2="34" y2="33.5" stroke="#2D7D74" strokeWidth="1.8" />
      <rect x="10" y="16" width="8.5" height="6.5" rx="0.8" stroke="#2D7D74" strokeWidth="1.5" fill="#EBF6F4" />
      <rect x="21.5" y="16" width="8.5" height="6.5" rx="0.8" stroke="#2D7D74" strokeWidth="1.5" />
      <rect x="10" y="25.5" width="7" height="8" rx="0.8" stroke="#2D7D74" strokeWidth="1.5" />
      <rect x="18" y="25.5" width="7" height="8" rx="0.8" stroke="#2D7D74" strokeWidth="1.5" fill="#EBF6F4" />
      <rect x="26" y="25.5" width="5" height="8" rx="0.8" stroke="#2D7D74" strokeWidth="1.5" />
    </svg>
  );
}

/** Amber warning triangle + hourglass (Expiring Soon FEFO) */
export function ExpiryHourglassIcon({ className = '', size = 34 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M17.5 6.8L4.5 29.8C3.7 31.2 4.7 33 6.3 33H24.5"
        stroke="#C97A12"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 6.8L25.5 21"
        stroke="#C97A12"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <line x1="17.5" y1="15.5" x2="17.5" y2="23" stroke="#C97A12" strokeWidth="2" strokeLinecap="round" />
      <circle cx="17.5" cy="27.2" r="1.2" fill="#C97A12" />
      {/* Mini Hourglass at bottom-right */}
      <path d="M26 20H35.5M26 34H35.5" stroke="#C97A12" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M27.3 20C27.3 24 30.7 25.5 30.7 27C30.7 28.5 27.3 30 27.3 34" stroke="#C97A12" strokeWidth="1.6" fill="#FEF4E2" />
      <path d="M34.2 20C34.2 24 30.8 25.5 30.8 27C30.8 28.5 34.2 30 34.2 34" stroke="#C97A12" strokeWidth="1.6" fill="#FEF4E2" />
      <path d="M28.6 33H32.9L30.75 30L28.6 33Z" fill="#D97706" />
    </svg>
  );
}

/** Crimson shield + exclamation (Expired / Quarantine) */
export function ShieldAlertIcon({ className = '', size = 34 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M20 5L32.5 9.8V19.6C32.5 27.4 27 32.8 20 35.5C13 32.8 7.5 27.4 7.5 19.6V9.8L20 5Z"
        stroke="#DC2626"
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill="#FEF2F2"
      />
      <line x1="20" y1="13.5" x2="20" y2="22.5" stroke="#DC2626" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="20" cy="27" r="1.35" fill="#DC2626" />
    </svg>
  );
}

/** Emerald shield + check (FEFO Compliance Rate) */
export function ShieldCheckIcon({ className = '', size = 34 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M20 5L32.5 9.8V19.6C32.5 27.4 27 32.8 20 35.5C13 32.8 7.5 27.4 7.5 19.6V9.8L20 5Z"
        stroke="#087F65"
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill="#EAF6F0"
      />
      <path
        d="M14.2 20.5L18.2 24.5L26 16"
        stroke="#087F65"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Clipboard with Rx mark (Prescription Queue) */
export function RxClipboardIcon({ className = '', size = 28 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="9" y="8" width="22" height="27" rx="3" stroke="#4F6660" strokeWidth="1.9" />
      <rect x="14.5" y="5" width="11" height="5.5" rx="1.6" stroke="#4F6660" strokeWidth="1.8" fill="#FFFFFF" />
      <text x="13" y="24" fontSize="10.5" fontWeight="700" fill="#4F6660" fontFamily="ui-sans-serif, sans-serif">
        Rx
      </text>
      <line x1="14" y1="29" x2="26" y2="29" stroke="#4F6660" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Stopwatch / Velocity timer (Batch Velocity scatter header) */
export function VelocityTimerIcon({ className = '', size = 28 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <line x1="16" y1="5.5" x2="24" y2="5.5" stroke="#4F6660" strokeWidth="1.9" strokeLinecap="round" />
      <line x1="20" y1="5.5" x2="20" y2="9.5" stroke="#4F6660" strokeWidth="1.9" strokeLinecap="round" />
      <line x1="30" y1="11" x2="32.5" y2="8.5" stroke="#4F6660" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="20" cy="22" r="12" stroke="#4F6660" strokeWidth="1.9" />
      <path d="M20 15V22L25 25" stroke="#4F6660" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Shopping bag / Recent Orders header icon */
export function OrdersBagIcon({ className = '', size = 28 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M9 13H31L29 33H11L9 13Z" stroke="#4F6660" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M14.5 13V10.5C14.5 7.5 17 5.5 20 5.5C23 5.5 25.5 7.5 25.5 10.5V13" stroke="#4F6660" strokeWidth="1.9" strokeLinecap="round" />
      <line x1="15.5" y1="20.5" x2="24.5" y2="20.5" stroke="#4F6660" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="16.5" y1="25.5" x2="23.5" y2="25.5" stroke="#4F6660" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Compact POS terminal outline icon for Switch Portal */
export function PosTerminalIcon({ className = '', size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" className={className}>
      <rect x="6" y="12" width="16" height="11" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <rect x="9" y="5" width="10" height="7" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
      <line x1="9.5" y1="16" x2="12" y2="16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="16" y1="16" x2="18.5" y2="16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="9.5" y1="19.5" x2="18.5" y2="19.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Compact Storefront awning outline icon for Switch Portal */
export function StoreAwningIcon({ className = '', size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" className={className}>
      <path d="M5 11L7 5H21L23 11" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M5 11C5 13 6.8 14 8.5 14C10.2 14 11.5 13 11.5 11C11.5 13 12.8 14 14 14C15.2 14 16.5 13 16.5 11C16.5 13 17.8 14 19.5 14C21.2 14 23 13 23 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6.5 13.5V23H21.5V13.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="11.5" y="17" width="5" height="6" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** Compact Courier truck outline icon for Switch Portal */
export function CourierTruckIcon({ className = '', size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" className={className}>
      <rect x="4" y="8" width="12.5" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16.5 11H21L24 14.5V18H16.5V11Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="8.8" cy="19.5" r="2.2" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="20.2" cy="19.5" r="2.2" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.6" />
      <line x1="7.5" y1="12.5" x2="13" y2="12.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
