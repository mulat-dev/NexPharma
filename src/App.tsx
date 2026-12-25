/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  IconContext,
  SpinnerGap as Loader2,
  Database,
} from '@phosphor-icons/react';
import { PharmacyProvider, usePharmacy } from './context/PharmacyContext';
import { AppShell, ToastContainer } from './components/AppShell';
import { PosPortalShell } from './components/PosPortalShell';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardView } from './views/DashboardView';
import { ProductsView } from './views/ProductsView';
import { InventoryView } from './views/InventoryView';
import { PosView } from './views/PosView';
import { PurchasesView } from './views/PurchasesView';
import { OnlineStoreView } from './views/OnlineStoreView';
import { PrescriptionsView } from './views/PrescriptionsView';
import { PatientsView } from './views/PatientsView';
import { ReturnsView } from './views/ReturnsView';
import { ControlledLedgerView } from './views/ControlledLedgerView';
import { DeliveryPortalView } from './views/DeliveryPortalView';
import { AnalyticsView } from './views/AnalyticsView';
import { SettingsView } from './views/SettingsView';
import { VerifyReceiptView } from './views/VerifyReceiptView';
import { LanguageProvider } from './utils/i18n';

function SmartPharmacyRouter() {
  const {
    activeRoute,
    authReady,
    authUser,
    userProfile,
    isAdmin,
    isStaff,
    isDbOffline,
    isSeeded,
    isDbLoading,
    isSeeding,
    initializeSeedData,
  } = usePharmacy();

  const [verifyHash, setVerifyHash] = useState<string>(() =>
    window.location.hash.startsWith('#/verify/') ? window.location.hash : ''
  );

  useEffect(() => {
    const onHash = () => {
      setVerifyHash(window.location.hash.startsWith('#/verify/') ? window.location.hash : '');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (verifyHash) {
    return (
      <>
        <VerifyReceiptView
          hash={verifyHash}
          onClose={() => {
            window.location.hash = '#/pos';
            setVerifyHash('');
          }}
        />
        <ToastContainer />
      </>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-light-background flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-light-on-surface-variant">
          <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm font-medium">Connecting to NexPharma backend...</p>
        </div>
      </div>
    );
  }

  if (!authUser || !userProfile) {
    return (
      <>
        <AuthGate offline={isDbOffline} />
        <ToastContainer />
      </>
    );
  }

  // Separated Portal 1: Customer Storefront & Patient Portal
  if (!isStaff || activeRoute === 'online-store') {
    return (
      <>
        <OnlineStoreView />
        <ToastContainer />
      </>
    );
  }

  // Separated Portal 2: Courier Delivery Portal
  if (userProfile.role === 'delivery_courier' || activeRoute === 'delivery') {
    return (
      <>
        <DeliveryPortalView />
        <ToastContainer />
      </>
    );
  }

  // Separated Portal 3: Dedicated POS Terminal Mode
  if (userProfile.role === 'cashier' || activeRoute === 'pos') {
    return (
      <>
        <PosPortalShell>
          <PosView />
        </PosPortalShell>
        <ToastContainer />
      </>
    );
  }

  const showSeedBanner = isAdmin && !isSeeded && !isDbLoading;

  // Separated Portal 4: Admin & Clinical Operations Suite
  return (
    <>
      <AppShell>
        {showSeedBanner ? (
          <div className="bg-primary-container/50 border border-primary/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-light-on-surface">
                  Initialize your cloud pharmacy database
                </h2>
                <p className="text-sm text-light-on-surface-variant">
                  Firestore is connected and ready. Load the starter catalog, batch ledger, patients, prescriptions, delivery stops, and supplier records once to begin.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isSeeding}
              onClick={() => initializeSeedData(false)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-lg bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {isSeeding ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Initializing...</span>
                </>
              ) : (
                <span>Load Initial Data</span>
              )}
            </button>
          </div>
        ) : null}
        {activeRoute === 'dashboard' && <DashboardView />}
        {activeRoute === 'products' && <ProductsView />}
        {activeRoute === 'inventory' && <InventoryView />}
        {activeRoute === 'purchases' && <PurchasesView />}
        {activeRoute === 'prescriptions' && <PrescriptionsView />}
        {activeRoute === 'patients' && <PatientsView />}
        {activeRoute === 'returns' && <ReturnsView />}
        {activeRoute === 'compliance' && <ControlledLedgerView />}
        {activeRoute === 'accounting' && <AnalyticsView />}
        {activeRoute === 'settings' && <SettingsView />}
      </AppShell>
      <ToastContainer />
    </>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      <IconContext.Provider value={{ weight: 'duotone' }}>
        <LanguageProvider>
          <PharmacyProvider>
            {mapsQuotaExceeded ? (
              <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
                <span>
                  Google Maps Platform quota reached. If you are the app owner, visit{' '}
                  <a
                    href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold text-amber-950 hover:text-amber-800"
                  >
                    maps developer site
                  </a>{' '}
                  for instructions to update your account.
                </span>
              </div>
            ) : null}
            <SmartPharmacyRouter />
          </PharmacyProvider>
        </LanguageProvider>
      </IconContext.Provider>
    </ErrorBoundary>
  );
}

