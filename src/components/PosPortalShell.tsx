import React from 'react';
import {
  ArrowLeft,
  SignOut as LogOut,
} from '@phosphor-icons/react';
import { BrandLogo } from './BrandLogo';
import { LiveClock, LiveShiftTimer } from './LiveClock';
import { PWAInstallButton } from './PWAInstallButton';
import { usePharmacy } from '../context/PharmacyContext';
import { roleDisplayLabel } from '../services/firestoreService';
import { LanguageToggle, useLanguage } from '../utils/i18n';

export function PosPortalShell({ children }: { children: React.ReactNode }) {
  const { state, userProfile, setActiveRoute, signOut } = usePharmacy();
  const { t } = useLanguage();
  const canAccessAdmin =
    userProfile?.role === 'chief_pharmacist' ||
    userProfile?.role === 'branch_pharmacist' ||
    userProfile?.role === 'storekeeper' ||
    userProfile?.role === 'accountant';

  return (
    <div className="min-h-screen flex flex-col bg-light-background text-light-on-background">
      <header className="h-[64px] bg-light-surface border-b border-light-outline-variant px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo variant="mark" size={36} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-light-on-surface leading-tight truncate">
              NexPharma · POS Terminal
            </p>
            <p className="text-xs text-light-on-surface-variant leading-tight truncate flex items-center gap-1.5">
              <span>
                {state.activeBranch} · Shift #{state.shiftNumber} ({state.shiftOpen ? 'Open' : 'Closed'})
              </span>
              {state.shiftOpen ? (
                <LiveShiftTimer shiftNumber={state.shiftNumber} shiftOpen={state.shiftOpen} className="text-[11px]" />
              ) : null}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <LiveClock className="hidden md:inline-flex" />
          <PWAInstallButton variant="header" />
          <LanguageToggle compact />
          {canAccessAdmin ? (
            <button
              type="button"
              onClick={() => setActiveRoute('dashboard')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-light-outline-variant hover:bg-light-surface-container text-xs font-semibold whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              {t('header.adminSuite', 'Admin Suite')}
            </button>
          ) : null}
          <div className="hidden sm:flex flex-col text-right pl-2 border-l border-light-outline-variant">
            <span className="text-xs font-semibold text-light-on-surface leading-tight">
              {userProfile?.displayName}
            </span>
            <span className="text-[11px] text-light-on-surface-variant leading-tight">
              {userProfile ? roleDisplayLabel(userProfile.role) : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => signOut()}
            aria-label={t('header.signOut', 'Sign out')}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container hover:text-error"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>
      <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
    </div>
  );
}
