import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Calculator,
  MagnifyingGlass as Search,
  Bell,
  List as Menu,
  X,
  Warning as AlertTriangle,
  Clock,
  Info,
  CheckCircle as CheckCircle2,
  SignOut as LogOut,
  House,
  Pill,
  Package,
  ShoppingBag,
  ClipboardText,
  Users,
  ArrowCounterClockwise,
  ShieldCheck,
  ChartBar,
  Sliders,
} from '@phosphor-icons/react';
import { BrandLogo } from './BrandLogo';
import { PosTerminalIcon, StoreAwningIcon, CourierTruckIcon } from './ClinicalIcons';
import { LiveClock, LiveShiftTimer } from './LiveClock';
import { PWAInstallButton } from './PWAInstallButton';
import { usePharmacy } from '../context/PharmacyContext';
import { roleDisplayLabel } from '../services/firestoreService';
import { LanguageToggle, useLanguage } from '../utils/i18n';
import type { BranchName, RouteId, UserRole } from '../types';

type NavIconComp = React.ComponentType<{
  className?: string;
  weight?: 'regular' | 'bold' | 'duotone' | 'fill';
  'aria-hidden'?: boolean;
}>;

const NAV_ITEMS: {
  id: RouteId;
  label: string;
  labelKey: string;
  Icon: NavIconComp;
  badge?: 'inv' | 'rx';
  roles?: UserRole[];
}[] = [
  { id: 'dashboard', label: 'Dashboard', labelKey: 'nav.dashboard', Icon: House },
  { id: 'products', label: 'Products', labelKey: 'nav.products', Icon: Pill, roles: ['chief_pharmacist', 'branch_pharmacist', 'storekeeper'] },
  { id: 'inventory', label: 'Inventory & Batches', labelKey: 'nav.inventory', Icon: Package, badge: 'inv', roles: ['chief_pharmacist', 'branch_pharmacist', 'storekeeper'] },
  { id: 'purchases', label: 'Purchases & Forecasting', labelKey: 'nav.purchases', Icon: ShoppingBag, roles: ['chief_pharmacist', 'branch_pharmacist', 'storekeeper'] },
  { id: 'prescriptions', label: 'Prescriptions', labelKey: 'nav.prescriptions', Icon: ClipboardText, badge: 'rx', roles: ['chief_pharmacist', 'branch_pharmacist'] },
  { id: 'patients', label: 'Patients & Refills', labelKey: 'nav.patients', Icon: Users, roles: ['chief_pharmacist', 'branch_pharmacist'] },
  { id: 'returns', label: 'Returns & Waste', labelKey: 'nav.returns', Icon: ArrowCounterClockwise, roles: ['chief_pharmacist', 'branch_pharmacist', 'storekeeper'] },
  { id: 'compliance', label: 'Controlled Ledger', labelKey: 'nav.compliance', Icon: ShieldCheck, roles: ['chief_pharmacist', 'branch_pharmacist'] },
  { id: 'accounting', label: 'Accounting & Reports', labelKey: 'nav.accounting', Icon: ChartBar, roles: ['chief_pharmacist', 'accountant'] },
  { id: 'settings', label: 'Administration', labelKey: 'nav.settings', Icon: Sliders, roles: ['chief_pharmacist'] },
];

const BRANCHES: BranchName[] = [
  'Main Branch — Downtown',
  'Northside Clinic Branch',
  'Westgate Express',
];

export function ToastContainer() {
  const { toasts, dismissToast } = usePharmacy();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none no-print">
      {toasts.map((toast) => {
        const icon =
          toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-error shrink-0" />
          ) : toast.type === 'warning' ? (
            <Clock className="w-4 h-4 text-warning shrink-0" />
          ) : toast.type === 'info' ? (
            <Info className="w-4 h-4 text-info shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
          );
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto bg-light-surface border border-light-outline-variant shadow-lg rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-sm text-light-on-surface"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {icon}
              <span className="truncate font-medium">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-light-on-surface-variant hover:text-light-on-surface shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    activeRoute,
    setActiveRoute,
    setActiveBranch,
    globalSearch,
    setGlobalSearch,
    pendingRxCount,
    batchAlertCount,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    userProfile,
    signOut,
    switchPortal,
  } = usePharmacy();
  const { t } = useLanguage();

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.roles || (userProfile && item.roles.includes(userProfile.role))
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const q = globalSearch.trim().toLowerCase();
  const matchingProducts = q
    ? state.products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.includes(q)
      )
    : [];
  const matchingBatches = q
    ? state.batches.filter(
        (b) => b.batchNo.toLowerCase().includes(q) || b.medicine.toLowerCase().includes(q)
      )
    : [];
  const matchingRx = q
    ? state.prescriptions.filter(
        (r) => r.id.toLowerCase().includes(q) || r.patientName.toLowerCase().includes(q)
      )
    : [];
  const hasSearchResults = matchingProducts.length + matchingBatches.length + matchingRx.length > 0;

  const handleNav = (id: RouteId) => {
    setActiveRoute(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-background text-light-on-background overflow-x-clip">
      {/* Persistent Desktop Sidebar (250px) */}
      <aside className="hidden lg:flex w-[250px] shrink-0 bg-light-surface border-r border-light-outline-variant flex-col sticky top-0 h-[100dvh] overflow-hidden no-print">
        <div className="overflow-y-auto flex-1 min-h-0 scrollbar-subtle">
          {/* Brand Header (72px) */}
          <div className="h-[72px] px-6 flex items-center justify-between border-b border-light-outline-variant">
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              <BrandLogo variant="mark" size={38} />
              <div className="flex flex-col min-w-0">
                <span className="text-base font-semibold text-light-on-surface leading-tight whitespace-nowrap">
                  NexPharma
                </span>
                <span className="text-xs font-medium text-light-on-surface-variant whitespace-nowrap">
                  Operations Suite
                </span>
              </div>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Primary Navigation" className="p-4 flex flex-col gap-1">
            {visibleNavItems.map((item) => {
              const isActive = activeRoute === item.id;
              const count = item.badge === 'inv' ? batchAlertCount : item.badge === 'rx' ? pendingRxCount : 0;
              const NavIcon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all duration-150 group ${
                    isActive
                      ? 'bg-primary-container text-primary font-semibold shadow-xs'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <NavIcon
                      weight={isActive ? 'duotone' : 'regular'}
                      aria-hidden={true}
                      className={`w-[19px] h-[19px] shrink-0 ${
                        isActive ? 'text-primary' : 'text-light-on-surface-variant group-hover:text-light-on-surface'
                      }`}
                    />
                    <span className="text-[13px] truncate">{t(item.labelKey, item.label)}</span>
                  </span>
                  {item.badge && count > 0 ? (
                    <span
                      className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${
                        item.badge === 'inv'
                          ? 'bg-warning-container text-on-warning-container'
                          : isActive
                          ? 'bg-light-surface text-primary'
                          : 'bg-primary-container text-primary'
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Dedicated Portals Switcher + Shift Footer */}
        <div className="flex flex-col gap-3 p-4 border-t border-light-outline-variant bg-light-surface-container-low">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-light-on-surface-variant">
              {t('header.switchPortal', 'Switch Portal')}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => switchPortal('pos')}
                className="flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-xl bg-light-surface border border-light-outline-variant hover:border-primary hover:text-primary hover:shadow-sm transition-all text-[11px] font-semibold text-light-on-surface group"
              >
                <PosTerminalIcon size={22} className="text-light-on-surface-variant group-hover:text-primary transition-colors" />
                {t('portal.pos', 'POS')}
              </button>
              <button
                type="button"
                onClick={() => switchPortal('store')}
                className="flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-xl bg-light-surface border border-light-outline-variant hover:border-primary hover:text-primary hover:shadow-sm transition-all text-[11px] font-semibold text-light-on-surface group"
              >
                <StoreAwningIcon size={22} className="text-light-on-surface-variant group-hover:text-primary transition-colors" />
                {t('portal.store', 'Store')}
              </button>
              <button
                type="button"
                onClick={() => switchPortal('delivery')}
                className="flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-xl bg-light-surface border border-light-outline-variant hover:border-primary hover:text-primary hover:shadow-sm transition-all text-[11px] font-semibold text-light-on-surface group"
              >
                <CourierTruckIcon size={22} className="text-light-on-surface-variant group-hover:text-primary transition-colors" />
                {t('portal.courier', 'Courier')}
              </button>
            </div>
          </div>
          <PWAInstallButton variant="sidebar" />
          <div className="flex flex-col gap-0.5 pt-2 border-t border-light-outline-variant">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-light-on-surface-variant tabular-nums">
                Cashier Shift #{state.shiftNumber}
              </span>
              <span
                className={`text-xs font-semibold ${state.shiftOpen ? 'text-primary' : 'text-light-on-surface-variant'}`}
              >
                {state.shiftOpen ? 'Open' : 'Closed'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <LiveShiftTimer shiftNumber={state.shiftNumber} shiftOpen={state.shiftOpen} />
              <span className="text-[11px] text-light-on-surface-variant truncate">
                {state.settings.enforceFefo ? 'FEFO Active' : 'Manual Mode'}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer (portaled to body to avoid clipping/stacking bugs) */}
      {mobileMenuOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[100] lg:hidden flex"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation"
            >
              <div
                className="absolute inset-0 z-0 bg-[#172B27]/45 backdrop-blur-[1px] touch-none"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
              <aside className="relative z-10 w-[280px] max-w-[85vw] h-full bg-light-surface flex flex-col overflow-hidden shadow-2xl">
                {/* Drawer Header */}
                <div className="shrink-0 h-[60px] px-4 flex items-center justify-between border-b border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() => handleNav('dashboard')}
                    className="flex items-center gap-2.5 text-left"
                  >
                    <BrandLogo variant="mark" size={32} />
                    <div className="flex flex-col leading-tight">
                      <span className="text-sm font-semibold text-light-on-surface">NexPharma</span>
                      <span className="text-[11px] text-light-on-surface-variant">Operations Suite</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-light-on-surface hover:bg-light-surface-container shrink-0"
                  >
                    <X className="w-5 h-5" weight="bold" aria-hidden="true" />
                  </button>
                </div>

            {/* Scrollable Nav Items */}
            <nav
              aria-label="Mobile Primary Navigation"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-subtle p-3 flex flex-col gap-1"
            >
              {visibleNavItems.map((item) => {
                const isActive = activeRoute === item.id;
                const count = item.badge === 'inv' ? batchAlertCount : item.badge === 'rx' ? pendingRxCount : 0;
                const NavIcon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors shrink-0 ${
                      isActive
                        ? 'bg-primary-container text-primary font-semibold'
                        : 'text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <NavIcon
                        weight={isActive ? 'duotone' : 'regular'}
                        aria-hidden={true}
                        className={`w-[19px] h-[19px] shrink-0 ${isActive ? 'text-primary' : 'text-light-on-surface-variant'}`}
                      />
                      <span className="text-[13px] truncate">{t(item.labelKey, item.label)}</span>
                    </span>
                    {item.badge && count > 0 ? (
                      <span
                        className={`text-[11px] font-semibold tabular-nums min-w-[22px] h-[22px] inline-flex items-center justify-center px-1.5 rounded-full shrink-0 ${
                          item.badge === 'inv'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-primary-container text-primary'
                        }`}
                      >
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Fixed Drawer Footer (Always Visible) */}
            <div className="shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2.5">
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-light-on-surface-variant px-0.5">
                  {t('header.switchPortal', 'Switch Portal')}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      switchPortal('pos');
                      setMobileMenuOpen(false);
                    }}
                    className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-light-surface border border-light-outline-variant text-[11px] font-semibold text-light-on-surface active:scale-[0.98]"
                  >
                    <PosTerminalIcon size={19} className="text-light-on-surface-variant" />
                    {t('portal.pos', 'POS')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      switchPortal('store');
                      setMobileMenuOpen(false);
                    }}
                    className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-light-surface border border-light-outline-variant text-[11px] font-semibold text-light-on-surface active:scale-[0.98]"
                  >
                    <StoreAwningIcon size={19} className="text-light-on-surface-variant" />
                    {t('portal.store', 'Store')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      switchPortal('delivery');
                      setMobileMenuOpen(false);
                    }}
                    className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-light-surface border border-light-outline-variant text-[11px] font-semibold text-light-on-surface active:scale-[0.98]"
                  >
                    <CourierTruckIcon size={19} className="text-light-on-surface-variant" />
                    {t('portal.courier', 'Courier')}
                  </button>
                </div>
              </div>
              <PWAInstallButton variant="sidebar" onAction={() => setMobileMenuOpen(false)} />
              <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between gap-2">
                <LiveShiftTimer shiftNumber={state.shiftNumber} shiftOpen={state.shiftOpen} />
                <LanguageToggle compact />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant">
                <LiveClock className="inline-flex text-[11px] px-2 py-1" />
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    signOut();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-error hover:bg-error-container/40 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('header.signOut', 'Sign out')}
                </button>
              </div>
            </div>
            </aside>
          </div>,
          document.body
        )
        : null}

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="bg-light-surface border-b border-light-outline-variant sticky top-0 z-30 no-print">
          <div className="h-[60px] lg:h-[72px] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container shrink-0 shadow-2xs"
            >
              <Menu className="w-5 h-5" weight="bold" aria-hidden="true" />
            </button>

            {/* Branch Selector */}
            <div className="relative flex items-center flex-1 min-w-0 max-w-[200px] lg:flex-none lg:w-[195px]">
              <label htmlFor="branch-select" className="sr-only">
                Active Branch
              </label>
              <select
                id="branch-select"
                value={state.activeBranch}
                onChange={(e) => setActiveBranch(e.target.value as BranchName)}
                className="w-full min-h-[40px] pl-2.5 pr-7 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-[13px] font-medium focus:border-primary focus:ring-1 focus:ring-primary truncate"
              >
                {BRANCHES.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
            </div>

            {/* Global Search (inline on xl+) */}
            <div ref={searchRef} className="hidden xl:flex items-center flex-1 min-w-[180px] max-w-md relative">
              <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 pointer-events-none" />
              <label htmlFor="global-search" className="sr-only">
                Search medicines, batches, orders, or prescriptions
              </label>
              <input
                id="global-search"
                type="search"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t('header.searchPlaceholder', 'Search medicine, batch, SKU, or Rx ID...')}
                className="w-full min-h-[42px] pl-9 pr-4 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface placeholder:text-light-on-surface-variant text-sm focus:border-primary focus:ring-1 focus:ring-primary"
              />
              {searchFocused && q ? (
                <div className="absolute top-full left-0 right-0 mt-1.5 bg-light-surface border border-light-outline-variant rounded-xl shadow-lg p-2 z-50 max-h-80 overflow-y-auto">
                  {!hasSearchResults ? (
                    <p className="px-3 py-4 text-xs text-light-on-surface-variant text-center">
                      No results for &ldquo;{globalSearch}&rdquo;
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {matchingProducts.length > 0 ? (
                        <div>
                          <p className="px-2 py-1 text-[11px] font-semibold text-light-on-surface-variant">
                            Products
                          </p>
                          {matchingProducts.slice(0, 4).map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setActiveRoute('pos');
                                setSearchFocused(false);
                              }}
                              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-light-surface-container flex items-center justify-between gap-2 text-sm"
                            >
                              <span className="font-medium text-light-on-surface truncate">{p.name}</span>
                              <span className="font-mono text-xs text-light-on-surface-variant shrink-0">{p.sku}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {matchingBatches.length > 0 ? (
                        <div>
                          <p className="px-2 py-1 text-[11px] font-semibold text-light-on-surface-variant">
                            Inventory Batches
                          </p>
                          {matchingBatches.slice(0, 4).map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                setActiveRoute('inventory');
                                setSearchFocused(false);
                              }}
                              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-light-surface-container flex items-center justify-between gap-2 text-sm"
                            >
                              <span className="font-medium text-light-on-surface truncate">{b.medicine}</span>
                              <span className="font-mono text-xs text-primary shrink-0">{b.batchNo}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {matchingRx.length > 0 ? (
                        <div>
                          <p className="px-2 py-1 text-[11px] font-semibold text-light-on-surface-variant">
                            Prescriptions
                          </p>
                          {matchingRx.slice(0, 3).map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => {
                                setActiveRoute('prescriptions');
                                setSearchFocused(false);
                              }}
                              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-light-surface-container flex items-center justify-between gap-2 text-sm"
                            >
                              <span className="font-medium text-light-on-surface truncate">{r.patientName}</span>
                              <span className="font-mono text-xs text-light-on-surface-variant shrink-0">{r.id}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Header Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              aria-label="Toggle search"
              className="xl:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:bg-light-surface-container transition-colors shrink-0"
            >
              {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            {userProfile &&
            ['chief_pharmacist', 'branch_pharmacist', 'cashier'].includes(userProfile.role) ? (
              <button
                type="button"
                onClick={() => setActiveRoute('pos')}
                aria-label={t('header.openPos', 'Open POS')}
                className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:px-3.5 rounded-lg bg-primary text-on-primary hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Calculator className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="text-sm font-semibold hidden md:inline">{t('header.openPos', 'Open POS')}</span>
              </button>
            ) : null}

            <LiveClock className="hidden lg:inline-flex" />

            <PWAInstallButton variant="header" />

            <div className="hidden sm:inline-flex shrink-0">
              <LanguageToggle compact />
            </div>

            {/* Notifications */}
            <div ref={notifRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors relative"
              >
                <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
                {unreadNotificationCount > 0 ? (
                  <span
                    aria-label="Unread alerts"
                    className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-error ring-2 ring-light-surface"
                  />
                ) : null}
              </button>

              {notifOpen ? (
                <div className="fixed inset-x-3 top-[68px] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-96 bg-light-surface border border-light-outline-variant rounded-xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between">
                    <span className="text-sm font-semibold text-light-on-surface">
                      Alerts &amp; Activity ({unreadNotificationCount} unread)
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs font-medium text-primary hover:text-primary-dark"
                    >
                      Mark all read
                    </button>
                  </div>
                  <ul className="divide-y divide-light-outline-variant max-h-80 overflow-y-auto">
                    {state.notifications.map((n) => (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            setActiveRoute(n.route);
                            setNotifOpen(false);
                          }}
                          className={`w-full px-4 py-3 text-left hover:bg-light-surface-container-low transition-colors flex items-start justify-between gap-3 ${
                            n.read ? 'opacity-75' : 'bg-primary-container/20'
                          }`}
                        >
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <span className="text-[13px] font-semibold text-light-on-surface">{n.title}</span>
                            <span className="text-xs text-light-on-surface-variant">{n.detail}</span>
                          </div>
                          <span className="text-[11px] text-light-on-surface-variant whitespace-nowrap tabular-nums shrink-0">
                            {n.time}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            {/* User Profile */}
            <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-light-outline-variant shrink-0">
              <button
                type="button"
                onClick={() => setActiveRoute('settings')}
                title={`${userProfile?.displayName ?? 'Staff Member'} — ${userProfile ? roleDisplayLabel(userProfile.role) : 'Authenticated'}`}
                className="flex items-center gap-2 text-left hover:opacity-85 transition-opacity"
              >
                <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-[13px] font-semibold shrink-0">
                  {userProfile?.initials ?? 'NP'}
                </div>
                <div className="hidden 2xl:flex flex-col">
                  <span className="text-[13px] font-semibold text-light-on-surface leading-tight whitespace-nowrap max-w-[140px] truncate">
                    {userProfile?.displayName ?? 'Staff Member'}
                  </span>
                  <span className="text-xs text-light-on-surface-variant leading-tight whitespace-nowrap">
                    {userProfile ? roleDisplayLabel(userProfile.role) : 'Authenticated'}
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => signOut()}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container hover:text-error transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          </div>

          {/* Expandable Search Bar for phones, tablets, and compact laptops (< xl) */}
          {mobileSearchOpen ? (
            <div className="xl:hidden px-3 sm:px-4 lg:px-6 pb-3 border-t border-light-outline-variant/60 pt-2.5">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder={t('header.searchPlaceholder', 'Search medicine, batch, SKU, or Rx ID...')}
                  className="w-full min-h-[40px] pl-9 pr-4 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface placeholder:text-light-on-surface-variant text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
              {q ? (
                <div className="mt-1.5 bg-light-surface border border-light-outline-variant rounded-xl shadow-lg p-2 max-h-72 overflow-y-auto">
                  {!hasSearchResults ? (
                    <p className="px-3 py-3 text-xs text-light-on-surface-variant text-center">
                      No results for &ldquo;{globalSearch}&rdquo;
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {matchingProducts.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setActiveRoute('pos');
                            setMobileSearchOpen(false);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-light-surface-container flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="font-medium text-light-on-surface truncate">{p.name}</span>
                          <span className="font-mono text-xs text-light-on-surface-variant shrink-0">{p.sku}</span>
                        </button>
                      ))}
                      {matchingBatches.slice(0, 3).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setActiveRoute('inventory');
                            setMobileSearchOpen(false);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-light-surface-container flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="font-medium text-light-on-surface truncate">{b.medicine}</span>
                          <span className="font-mono text-xs text-primary shrink-0">{b.batchNo}</span>
                        </button>
                      ))}
                      {matchingRx.slice(0, 3).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setActiveRoute('prescriptions');
                            setMobileSearchOpen(false);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-light-surface-container flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="font-medium text-light-on-surface truncate">{r.patientName}</span>
                          <span className="font-mono text-xs text-light-on-surface-variant shrink-0">{r.id}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-7 flex flex-col gap-5 sm:gap-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
