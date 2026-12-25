import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type AppLanguage = 'en' | 'am';

const STORAGE_KEY = 'smart_pharmacy_lang';

const TRANSLATIONS: Record<string, { en: string; am: string }> = {
  // Navigation
  'nav.dashboard': { en: 'Dashboard', am: 'ዳሽቦርድ' },
  'nav.products': { en: 'Products', am: 'መድኃኒቶች' },
  'nav.inventory': { en: 'Inventory & Batches', am: 'ክምችት እና ባች' },
  'nav.purchases': { en: 'Purchases & Forecasting', am: 'ግዢ እና ትንበያ' },
  'nav.prescriptions': { en: 'Prescriptions', am: 'የሐኪም ማዘዣ' },
  'nav.patients': { en: 'Patients & Refills', am: 'ታካሚዎች' },
  'nav.returns': { en: 'Returns & Waste', am: 'ተመላሽ እና ብክነት' },
  'nav.compliance': { en: 'Controlled Ledger', am: 'ቁጥጥር መዝገብ' },
  'nav.accounting': { en: 'Accounting & Reports', am: 'ሂሳብ እና ሪፖርት' },
  'nav.settings': { en: 'Administration', am: 'አስተዳደር' },

  // Header & Portals
  'header.openPos': { en: 'Open POS', am: 'POS ክፈት' },
  'header.switchPortal': { en: 'Switch Portal', am: 'ገጽ ቀይር' },
  'header.signOut': { en: 'Sign out', am: 'ውጣ' },
  'header.adminSuite': { en: 'Admin Suite', am: 'አስተዳደር' },
  'header.searchPlaceholder': {
    en: 'Search medicine, batch, SKU, or Rx ID...',
    am: 'መድኃኒት፣ ባች፣ SKU ወይም Rx ፈልግ...',
  },

  // Portal Labels
  'portal.pos': { en: 'POS', am: 'POS' },
  'portal.store': { en: 'Store', am: 'ሱቅ' },
  'portal.courier': { en: 'Courier', am: 'ማድረስ' },

  // POS Labels
  'pos.currentSale': { en: 'Current Sale', am: 'የአሁኑ ሽያጭ' },
  'pos.subtotal': { en: 'Subtotal', am: 'ንዑስ ድምር' },
  'pos.discount': { en: 'Authorized Discount', am: 'ቅናሽ' },
  'pos.tax': { en: 'Sales Tax', am: 'ታክስ' },
  'pos.totalDue': { en: 'Total Due', am: 'ጠቅላላ ክፍያ' },
  'pos.paymentMethod': { en: 'Payment Method', am: 'የክፍያ ዘዴ' },
  'pos.completeSale': { en: 'Complete Sale', am: 'ሽያጩን አጠናቅቅ' },
  'pos.printReceipt': { en: 'Print 80mm Receipt', am: 'ደረሰኝ አትም' },
  'pos.add': { en: 'Add', am: 'ጨምር' },
  'pos.emptyCart': { en: 'Cart is empty', am: 'ጋሪው ባዶ ነው' },

  // Storefront Tabs & Actions
  'store.shop': { en: 'Shop', am: 'ሱቅ' },
  'store.myOrders': { en: 'My Orders', am: 'ትዕዛዞቼ' },
  'store.prescriptions': { en: 'Prescriptions & Refills', am: 'ማዘዣዎች' },
  'store.profile': { en: 'Profile & Loyalty', am: 'መገለጫ' },
  'store.trackOrder': { en: 'Track Order', am: 'ትዕዛዝ ተከታተል' },
  'store.submitRx': { en: 'Submit Rx', am: 'ማዘዣ ላክ' },
  'store.searchPlaceholder': {
    en: 'Search medicines, generics, or health needs...',
    am: 'መድኃኒቶችን ወይም የጤና ምርቶችን ፈልግ...',
  },

  // Analytics
  'analytics.title': { en: 'Analytics & Reports', am: 'ትንታኔ እና ሪፖርቶች' },
  'analytics.liveDb': { en: 'Live DB', am: 'ቀጥታ ዳታ' },
  'analytics.projected': { en: 'Projected H2', am: 'ትንበያ H2' },
  'analytics.netSales': { en: 'Net Sales', am: 'የተጣራ ሽያጭ' },
  'analytics.cogs': { en: 'Cost of Goods Sold', am: 'የዕቃ ወጪ' },
  'analytics.grossProfit': { en: 'Gross Profit', am: 'ጠቅላላ ትርፍ' },
  'analytics.operatingProfit': { en: 'Operating Profit', am: 'የሥራ ትርፍ' },
};

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: (key: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function readInitialLang(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'am' ? 'am' : 'en';
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(readInitialLang);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors (private browsing)
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      const entry = TRANSLATIONS[key];
      if (!entry) return fallback ?? key;
      return entry[lang] || entry.en || fallback || key;
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLanguage();
  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center rounded-lg border border-light-outline-variant bg-light-surface-container-low p-0.5 shrink-0 ${
        compact ? 'text-[11px]' : 'text-xs'
      }`}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`px-2 py-1 rounded-md font-semibold transition-colors ${
          lang === 'en'
            ? 'bg-primary text-on-primary shadow-sm'
            : 'text-light-on-surface-variant hover:text-light-on-surface'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('am')}
        aria-pressed={lang === 'am'}
        className={`px-2 py-1 rounded-md font-semibold transition-colors ${
          lang === 'am'
            ? 'bg-primary text-on-primary shadow-sm'
            : 'text-light-on-surface-variant hover:text-light-on-surface'
        }`}
      >
        አማ
      </button>
    </div>
  );
}
