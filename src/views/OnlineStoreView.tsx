import React, { useEffect, useMemo, useState } from 'react';
import {
  MagnifyingGlass as Search,
  UploadSimple as Upload,
  ShoppingCart,
  Heartbeat as HeartPulse,
  Drop as Droplets,
  Stethoscope,
  AppleLogo as Apple,
  FirstAidKit as BriefcaseMedical,
  ArrowLeft,
  Trash as Trash2,
  Package,
  Prescription as ClipboardPlus,
  UserCheck,
  Medal as Award,
  ArrowCounterClockwise as RotateCcw,
  CheckCircle as CheckCircle2,
  Storefront as Store,
} from '@phosphor-icons/react';
import { BrandLogo } from '../components/BrandLogo';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import { saveRxAttachment } from '../utils/rxAttachmentStore';
import { LanguageToggle, useLanguage } from '../utils/i18n';
import type { CartItem, Order, PaymentMethod, ProductCategory } from '../types';
import { formatCurrency } from '../utils/format';

type StoreTab = 'shop' | 'orders' | 'prescriptions' | 'profile';

const ORDER_STEPS: { key: Order['status']; label: string }[] = [
  { key: 'Pending Rx', label: 'Pending Rx' },
  { key: 'Ready for Dispatch', label: 'Ready' },
  { key: 'In Transit', label: 'In Transit' },
  { key: 'Delivered', label: 'Delivered' },
];

function getOrderStepIndex(status: Order['status']): number {
  if (status === 'Completed' || status === 'Delivered') return 3;
  if (status === 'In Transit') return 2;
  if (status === 'Ready for Dispatch') return 1;
  return 0;
}

const STORE_CATEGORIES: { label: string; category: ProductCategory; icon: React.ComponentType<{ className?: string }> }[] = [
  { label: 'Pain & Fever', category: 'Pain & Fever', icon: Stethoscope },
  { label: 'Diabetes Care', category: 'Diabetes Care', icon: Droplets },
  { label: 'Heart & BP', category: 'Heart & BP', icon: HeartPulse },
  { label: 'Vitamins', category: 'Vitamins', icon: Apple },
  { label: 'First Aid', category: 'First Aid', icon: BriefcaseMedical },
];

export function OnlineStoreView() {
  const {
    state,
    setActiveRoute,
    getProductStock,
    submitOnlineRx,
    placeOnlineOrder,
    savePatientProfile,
    pushToast,
    isStaff,
    userProfile,
    signOut,
  } = usePharmacy();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<StoreTab>('shop');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'All'>('All');
  const [showAll, setShowAll] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([
    { productId: 'prod-pcm', qty: 1 },
    { productId: 'prod-ctz', qty: 1 },
  ]);
  const [cartOpen, setCartOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [rxModalOpen, setRxModalOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'FAQs' | 'Privacy' | 'Terms' | null>(null);

  // Track Order state
  const [trackId, setTrackId] = useState('ORD-8492');

  // Checkout state
  const [checkoutName, setCheckoutName] = useState('Elena Rostova');
  const [checkoutPhone, setCheckoutPhone] = useState('+1 (555) 318-4490');
  const [checkoutAddress, setCheckoutAddress] = useState('88 Maple St, Midtown');
  const [checkoutMethod, setCheckoutMethod] = useState<PaymentMethod>('Card');

  // Submit Rx state
  const [rxPatient, setRxPatient] = useState('');
  const [rxPrescriber, setRxPrescriber] = useState('');
  const [rxLicense, setRxLicense] = useState('');
  const [rxProductId, setRxProductId] = useState('prod-amx');
  const [rxQty, setRxQty] = useState(21);
  const [rxFileName, setRxFileName] = useState('prescription_scan.pdf');
  const [rxFile, setRxFile] = useState<File | null>(null);
  const [rxNotes, setRxNotes] = useState('');

  const currency = state.settings.currency;
  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);

  const myPatientProfile = useMemo(() => {
    if (!userProfile) return undefined;
    return (
      state.patients.find((p) => p.ownerUid && p.ownerUid === userProfile.uid) ??
      state.patients.find(
        (p) => p.fullName.trim().toLowerCase() === userProfile.displayName.trim().toLowerCase()
      )
    );
  }, [state.patients, userProfile]);

  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileDob, setProfileDob] = useState('1990-01-01');
  const [profileAllergies, setProfileAllergies] = useState('');
  const [profileConditions, setProfileConditions] = useState('');
  const [profileInsurance, setProfileInsurance] = useState('');

  useEffect(() => {
    setProfileName(myPatientProfile?.fullName ?? userProfile?.displayName ?? '');
    setProfilePhone(myPatientProfile?.phone ?? '');
    setProfileDob(myPatientProfile?.dob ?? '1990-01-01');
    setProfileAllergies(myPatientProfile?.allergies.join(', ') ?? '');
    setProfileConditions(myPatientProfile?.chronicConditions.join(', ') ?? '');
    setProfileInsurance(myPatientProfile?.insuranceProvider ?? '');
  }, [myPatientProfile?.id, userProfile?.displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  const computedLoyaltyPoints = useMemo(() => {
    if (myPatientProfile) return myPatientProfile.loyaltyPoints;
    return Math.round(state.orders.reduce((sum, o) => sum + o.total, 0) * 10);
  }, [myPatientProfile, state.orders]);

  const handleReorder = (order: Order) => {
    const otcItems = order.items.filter((item) => {
      const prod = state.products.find((p) => p.id === item.productId);
      return prod && !prod.rxRequired;
    });
    if (otcItems.length === 0) {
      pushToast('This order contains prescription-only items. Please submit a refill Rx.', 'info');
      setRxModalOpen(true);
      return;
    }
    setCart((prev) => {
      const next = [...prev];
      for (const item of otcItems) {
        const idx = next.findIndex((c) => c.productId === item.productId);
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: next[idx].qty + item.qty };
        } else {
          next.push({ productId: item.productId, qty: item.qty });
        }
      }
      return next;
    });
    setActiveTab('shop');
    setCartOpen(true);
    pushToast(`Loaded ${otcItems.length} item(s) from ${order.id} into your cart.`);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    const parseList = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    savePatientProfile({
      id: myPatientProfile?.id,
      ownerUid: myPatientProfile?.ownerUid || userProfile.uid,
      fullName: profileName.trim() || userProfile.displayName,
      phone: profilePhone.trim(),
      dob: profileDob || '1990-01-01',
      allergies: parseList(profileAllergies),
      chronicConditions: parseList(profileConditions),
      insuranceProvider: profileInsurance.trim(),
      loyaltyPoints: computedLoyaltyPoints,
      nextRefillDate: myPatientProfile?.nextRefillDate ?? '',
      refillMedication: myPatientProfile?.refillMedication ?? '',
      notes: myPatientProfile?.notes ?? '',
    });
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Keep featured order matching Stitch design
    const preferredOrder = ['prod-pcm', 'prod-amx', 'prod-omp', 'prod-ctz'];
    const ordered = [...state.products].sort((a, b) => {
      const ia = preferredOrder.indexOf(a.id);
      const ib = preferredOrder.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });
    return ordered.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.products, search, selectedCategory]);

  const displayedProducts = showAll || selectedCategory !== 'All' || search.trim() ? filteredProducts : filteredProducts.slice(0, 4);

  const addToCart = (productId: string, name: string) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId);
      if (existing) {
        return prev.map((i) => (i.productId === productId ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { productId, qty: 1 }];
    });
    pushToast(`Added ${name} to cart.`);
  };

  const cartLines = cart
    .map((line) => {
      const product = state.products.find((p) => p.id === line.productId);
      if (!product) return null;
      return { ...line, product, lineTotal: product.price * line.qty };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const cartSubtotal = cartLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const cartTax = Number(((cartSubtotal * state.settings.taxRate) / 100).toFixed(2));
  const cartTotal = Number((cartSubtotal + cartTax).toFixed(2));

  const trackedOrder = state.orders.find(
    (o) => o.id.toLowerCase() === trackId.trim().toLowerCase()
  );

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    placeOnlineOrder({
      customerName: checkoutName,
      phone: checkoutPhone,
      address: checkoutAddress,
      items: cart,
      paymentMethod: checkoutMethod,
    });
    setCart([]);
    setCartOpen(false);
  };

  const handleRxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxPatient.trim()) return;
    const created = submitOnlineRx({
      patientName: rxPatient,
      prescriber: rxPrescriber,
      prescriberLicense: rxLicense,
      productId: rxProductId,
      qty: rxQty,
      fileName: rxFile?.name || rxFileName,
      notes: rxNotes,
    });
    if (rxFile && created?.id) {
      try {
        await saveRxAttachment(created.id, rxFile);
        pushToast(`Attached "${rxFile.name}" for pharmacist inspection.`, 'info');
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Unable to cache file preview.', 'warning');
      }
    }
    setRxModalOpen(false);
    setRxPatient('');
    setRxPrescriber('');
    setRxLicense('');
    setRxFile(null);
    setRxFileName('prescription_scan.pdf');
    setRxNotes('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background text-light-on-background">
      {/* Subtle Return Bar to Staff Operations Suite */}
      <div className="bg-light-on-surface text-white text-xs px-4 py-1.5 flex items-center justify-between gap-4">
        <span>
          {isStaff
            ? `Customer Storefront Preview · Linked live to ${state.activeBranch}`
            : `Signed in as ${userProfile?.displayName ?? 'Customer'}`}
        </span>
        {isStaff ? (
          <button
            type="button"
            onClick={() => setActiveRoute('dashboard')}
            className="inline-flex items-center gap-1 font-semibold text-primary-container hover:underline whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Admin Suite
          </button>
        ) : (
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1 font-semibold text-primary-container hover:underline whitespace-nowrap"
          >
            Sign out
          </button>
        )}
      </div>

      {/* Customer Storefront Header */}
      <header className="bg-light-surface border-b border-light-outline-variant sticky top-0 z-20">
        <div className="max-w-[1280px] mx-auto px-4 lg:px-7 h-[72px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSearch('');
              setShowAll(false);
            }}
            className="flex items-center gap-2.5 shrink-0"
          >
            <BrandLogo variant="mark" size={38} />
            <span className="text-lg font-semibold text-light-on-surface whitespace-nowrap">
              NexPharma
            </span>
          </button>

          <div className="hidden md:flex items-center flex-1 max-w-lg relative">
            <Search className="w-[18px] h-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none" aria-hidden="true" />
            <label htmlFor="store-search" className="sr-only">
              Search medicines, vitamins, and health essentials
            </label>
            <input
              id="store-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('store.searchPlaceholder', 'Search medicines, generics, or health needs...')}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <nav aria-label="Store Navigation" className="flex items-center gap-2 shrink-0">
            <LanguageToggle compact />
            <button
              type="button"
              onClick={() => setTrackOpen(true)}
              className="hidden sm:inline-flex items-center min-h-[44px] px-3 text-[13px] font-medium text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
            >
              {t('store.trackOrder', 'Track Order')}
            </button>
            <button
              type="button"
              onClick={() => setRxModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary transition-colors text-sm font-semibold whitespace-nowrap"
            >
              <Upload className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="hidden sm:inline">{t('store.submitRx', 'Submit Rx')}</span>
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Shopping Cart with ${cartCount} items`}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark transition-colors text-sm font-semibold tabular-nums whitespace-nowrap"
            >
              <ShoppingCart className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>{cartCount}</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Customer Portal Tab Strip */}
      <div className="bg-light-surface border-b border-light-outline-variant">
        <div className="max-w-[1280px] mx-auto px-4 lg:px-7 flex items-center gap-1 overflow-x-auto py-2">
          {(
            [
              { id: 'shop', label: t('store.shop', 'Shop'), icon: Store },
              { id: 'orders', label: `${t('store.myOrders', 'My Orders')} (${state.orders.length})`, icon: Package },
              { id: 'prescriptions', label: `${t('store.prescriptions', 'Prescriptions & Refills')} (${state.prescriptions.length})`, icon: ClipboardPlus },
              { id: 'profile', label: t('store.profile', 'Profile & Loyalty'), icon: UserCheck },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Storefront Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 lg:px-7 py-8 flex flex-col gap-8">
        {activeTab === 'shop' ? (
          <>
            {/* Hero Banner */}
            <section className="bg-primary text-on-primary rounded-2xl p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-on-primary text-balance">
              Trusted pharmacy care, delivered from our licensed branch
            </h1>
            <p className="text-base text-on-primary/95 text-pretty">
              Order over-the-counter essentials or upload your prescription for licensed pharmacist verification and same-day delivery.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRxModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-lg bg-light-surface text-primary hover:bg-primary-container transition-colors text-sm font-semibold whitespace-nowrap"
            >
              <Upload className="w-5 h-5" aria-hidden="true" />
              <span>Upload Prescription</span>
            </button>
          </div>
        </section>

        {/* Browse Categories Strip */}
        <section aria-label="Shop by Category" className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-light-on-surface">Browse Categories</h2>
            {selectedCategory !== 'All' ? (
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className="text-[13px] font-semibold text-primary hover:text-primary-dark"
              >
                Reset Filter
              </button>
            ) : null}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {STORE_CATEGORIES.map(({ label, category, icon: Icon }) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(active ? 'All' : category)}
                  className={`rounded-2xl p-4 border transition-colors flex items-center gap-2.5 text-left ${
                    active
                      ? 'bg-primary-container border-primary text-on-primary-container'
                      : 'bg-light-surface border-light-outline-variant hover:border-primary text-light-on-surface'
                  }`}
                >
                  <Icon className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                  <span className="text-[13px] font-semibold">{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Featured Medicines Grid */}
        <section aria-label="Featured Medicines" className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-light-on-surface">
              {selectedCategory === 'All' ? 'Featured Medicines & Essentials' : selectedCategory}
            </h2>
            {selectedCategory === 'All' ? (
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="text-[13px] font-semibold text-primary hover:text-primary-dark"
              >
                {showAll ? 'Show Featured' : 'View All'}
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {displayedProducts.map((product) => {
              const { total } = getProductStock(product.id);
              const inStock = total > 0;
              return (
                <article
                  key={product.id}
                  className="h-full bg-light-surface border border-light-outline-variant rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        variant={product.rxRequired ? 'warning' : 'success'}
                        label={product.rxRequired ? 'Rx Required' : 'OTC'}
                      />
                      <span
                        className={`text-[13px] font-medium ${inStock ? 'text-primary' : 'text-error'}`}
                      >
                        {inStock ? 'In Stock' : 'Out of Stock'}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-light-on-surface pt-1">
                      {product.name}
                    </h3>
                    <p className="text-[13px] text-light-on-surface-variant">
                      {product.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant">
                    <span className="text-base font-semibold text-light-on-surface tabular-nums">
                      {formatCurrency(product.price, currency)}
                    </span>
                    {product.rxRequired ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRxProductId(product.id);
                          setRxModalOpen(true);
                        }}
                        className="min-h-[44px] px-4 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-[13px] font-semibold transition-colors whitespace-nowrap"
                      >
                        Submit Rx
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={() => addToCart(product.id, product.name)}
                        className="min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-45 text-[13px] font-semibold transition-colors whitespace-nowrap"
                      >
                        Add to Cart
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
          </>
        ) : activeTab === 'orders' ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-light-on-surface">My Orders &amp; Tracking</h1>
                <p className="text-sm text-light-on-surface-variant">
                  Live branch fulfillment timeline and one-click reordering for OTC essentials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackOpen(true)}
                className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant bg-light-surface text-sm font-semibold hover:bg-light-surface-container-low"
              >
                Lookup by Order ID
              </button>
            </div>

            {state.orders.length === 0 ? (
              <div className="bg-light-surface border border-light-outline-variant rounded-2xl p-10 text-center text-sm text-light-on-surface-variant">
                No orders yet. Visit the Shop tab to place your first order.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {state.orders.map((order) => {
                  const stepIdx = getOrderStepIndex(order.status);
                  return (
                    <article
                      key={order.id}
                      className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex flex-col gap-4"
                    >
                      <header className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-light-on-surface">
                              {order.id}
                            </span>
                            <StatusBadge
                              variant={
                                order.status === 'Completed' || order.status === 'Delivered'
                                  ? 'success'
                                  : order.status === 'In Transit'
                                  ? 'info'
                                  : 'warning'
                              }
                              label={order.status}
                            />
                          </div>
                          <p className="text-xs text-light-on-surface-variant mt-1 tabular-nums">
                            {order.createdAt} · {order.items.length} item(s) · {order.paymentMethod}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-base font-bold text-light-on-surface tabular-nums">
                            {formatCurrency(order.total, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleReorder(order)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            Reorder
                          </button>
                        </div>
                      </header>

                      {/* Status Timeline */}
                      <div className="grid grid-cols-4 gap-2 pt-2 border-t border-light-outline-variant">
                        {ORDER_STEPS.map((step, idx) => {
                          const done = idx <= stepIdx;
                          return (
                            <div key={step.key} className="flex flex-col gap-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  done ? 'bg-primary' : 'bg-light-outline-variant'
                                }`}
                              />
                              <span
                                className={`text-[11px] font-semibold flex items-center gap-1 ${
                                  done ? 'text-primary' : 'text-light-on-surface-variant'
                                }`}
                              >
                                {done ? <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" /> : null}
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs text-light-on-surface-variant">
                        {order.items.map((item) => (
                          <span
                            key={`${order.id}-${item.productId}`}
                            className="px-2.5 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant tabular-nums"
                          >
                            {item.qty}&times; {item.name}
                          </span>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === 'prescriptions' ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-light-on-surface">Prescriptions &amp; Refills</h1>
                <p className="text-sm text-light-on-surface-variant">
                  Track pharmacist approvals, review notes, and submit refill requests.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRxModalOpen(true)}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                Upload New Rx
              </button>
            </div>

            {state.prescriptions.length === 0 ? (
              <div className="bg-light-surface border border-light-outline-variant rounded-2xl p-10 text-center text-sm text-light-on-surface-variant">
                No prescriptions submitted yet. Upload a scan to start pharmacist verification.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {state.prescriptions.map((rx) => (
                  <article
                    key={rx.id}
                    className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex flex-col gap-3"
                  >
                    <header className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs text-light-on-surface-variant">{rx.id}</span>
                        <h2 className="text-base font-semibold text-light-on-surface">{rx.summary}</h2>
                      </div>
                      <StatusBadge
                        variant={
                          rx.status === 'Approved'
                            ? 'success'
                            : rx.status === 'Rejected'
                            ? 'error'
                            : 'warning'
                        }
                        label={rx.status}
                      />
                    </header>
                    <p className="text-xs text-light-on-surface-variant">
                      Patient: {rx.patientName} · Prescriber: {rx.prescriber} · Issued {rx.issuedDate}
                    </p>
                    {rx.notes ? (
                      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface">
                        <span className="font-semibold">Pharmacist Note: </span>
                        {rx.notes}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 flex flex-col gap-4">
              <div className="bg-primary text-on-primary rounded-2xl p-6 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-wide opacity-90">
                    NexPharma Rewards
                  </span>
                </div>
                <span className="text-4xl font-bold tabular-nums">{computedLoyaltyPoints}</span>
                <span className="text-xs opacity-90">
                  Available loyalty points · Earn 10 pts per unit spent
                </span>
              </div>
              {myPatientProfile?.nextRefillDate ? (
                <div className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 flex flex-col gap-1">
                  <span className="text-xs font-semibold text-primary">Upcoming Refill Reminder</span>
                  <span className="text-base font-semibold text-light-on-surface">
                    {myPatientProfile.refillMedication || 'Active prescription'}
                  </span>
                  <span className="text-xs text-light-on-surface-variant tabular-nums">
                    Due: {myPatientProfile.nextRefillDate}
                  </span>
                </div>
              ) : null}
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-8 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4"
            >
              <div>
                <h1 className="text-xl font-bold text-light-on-surface">Health Profile &amp; Safety Info</h1>
                <p className="text-xs text-light-on-surface-variant">
                  Keep allergies and insurance details updated so pharmacists can automatically screen your prescriptions.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium">Full Name</label>
                  <input
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium">Phone Number</label>
                  <input
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="+1 (555) 010-0000"
                    className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium">Date of Birth</label>
                  <input
                    type="date"
                    value={profileDob}
                    onChange={(e) => setProfileDob(e.target.value)}
                    className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium">Insurance Provider / ID</label>
                  <input
                    value={profileInsurance}
                    onChange={(e) => setProfileInsurance(e.target.value)}
                    placeholder="e.g. HealthShield #HS-8821"
                    className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label className="text-[13px] font-medium">Known Allergies (comma-separated)</label>
                  <input
                    value={profileAllergies}
                    onChange={(e) => setProfileAllergies(e.target.value)}
                    placeholder="e.g. Penicillin, Aspirin"
                    className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label className="text-[13px] font-medium">Chronic Conditions (comma-separated)</label>
                  <input
                    value={profileConditions}
                    onChange={(e) => setProfileConditions(e.target.value)}
                    placeholder="e.g. Hypertension, Type 2 Diabetes"
                    className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="min-h-[44px] px-6 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold"
                >
                  Save Profile &amp; Safety Alerts
                </button>
              </div>
            </form>
          </section>
        )}
      </main>

      {/* Storefront Footer */}
      <footer className="bg-light-surface border-t border-light-outline-variant py-6">
        <div className="max-w-[1280px] mx-auto px-4 lg:px-7 flex flex-wrap items-center justify-between gap-4">
          <span className="text-[13px] text-light-on-surface-variant">
            NexPharma · Licensed Online Dispensing · Lic #{state.settings.licenseId}
          </span>
          <div className="flex items-center gap-4">
            {(['FAQs', 'Privacy', 'Terms'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setInfoModal(item)}
                className="text-xs font-semibold text-light-on-surface-variant hover:text-light-on-surface"
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* Shopping Cart & Checkout Modal */}
      <Modal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={`Your Shopping Cart (${cartCount})`}
        subtitle="Same-day licensed branch delivery across local zones."
        maxWidth="max-w-xl"
      >
        {cartLines.length === 0 ? (
          <p className="py-8 text-center text-sm text-light-on-surface-variant">
            Your cart is empty. Browse OTC essentials to add items.
          </p>
        ) : (
          <form onSubmit={handleCheckoutSubmit} className="flex flex-col gap-4">
            <ul className="divide-y divide-light-outline-variant max-h-48 overflow-y-auto">
              {cartLines.map((line) => (
                <li key={line.productId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-light-on-surface truncate">{line.product.name}</p>
                    <p className="text-xs text-light-on-surface-variant tabular-nums">
                      {line.qty} &times; {formatCurrency(line.product.price, currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatCurrency(line.lineTotal, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((i) => i.productId !== line.productId))}
                      aria-label={`Remove ${line.product.name}`}
                      className="p-1.5 text-error hover:bg-error-container/50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="pt-3 border-t border-light-outline-variant text-sm flex flex-col gap-1">
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Subtotal</span>
                <span className="tabular-nums">{formatCurrency(cartSubtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Tax ({state.settings.taxRate}%)</span>
                <span className="tabular-nums">{formatCurrency(cartTax, currency)}</span>
              </div>
              <div className="flex justify-between font-bold text-base pt-2 border-t border-light-outline-variant">
                <span>Total</span>
                <span className="text-primary tabular-nums">{formatCurrency(cartTotal, currency)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <input
                required
                placeholder="Full Name"
                value={checkoutName}
                onChange={(e) => setCheckoutName(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
              <input
                required
                placeholder="Phone Number"
                value={checkoutPhone}
                onChange={(e) => setCheckoutPhone(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
              <input
                required
                placeholder="Delivery Address"
                value={checkoutAddress}
                onChange={(e) => setCheckoutAddress(e.target.value)}
                className="sm:col-span-2 min-h-[40px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
              <select
                value={checkoutMethod}
                onChange={(e) => setCheckoutMethod(e.target.value as PaymentMethod)}
                className="sm:col-span-2 min-h-[40px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
              >
                <option value="Card">Card / Online Payment</option>
                <option value="Mobile">Telebirr / CBE Birr (Mobile)</option>
                <option value="Cash">Cash on Delivery (COD)</option>
              </select>
            </div>

            <button
              type="submit"
              className="min-h-[44px] w-full rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              Place Order · {formatCurrency(cartTotal, currency)}
            </button>
          </form>
        )}
      </Modal>

      {/* Submit Prescription Modal */}
      <Modal
        open={rxModalOpen}
        onClose={() => setRxModalOpen(false)}
        title="Upload Prescription"
        subtitle="Files are routed directly to our licensed pharmacist review queue."
      >
        <form onSubmit={handleRxSubmit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Patient Name</label>
            <input
              required
              value={rxPatient}
              onChange={(e) => setRxPatient(e.target.value)}
              placeholder="e.g. Jordan Rivera"
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Prescriber Name</label>
              <input
                value={rxPrescriber}
                onChange={(e) => setRxPrescriber(e.target.value)}
                placeholder="Dr. Alan Mercer"
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">License #</label>
              <input
                value={rxLicense}
                onChange={(e) => setRxLicense(e.target.value)}
                placeholder="MD-44821"
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant font-mono text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 flex flex-col gap-1">
              <label className="text-[13px] font-medium">Medicine</label>
              <select
                value={rxProductId}
                onChange={(e) => setRxProductId(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
              >
                {state.products
                  .filter((p) => p.rxRequired)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Qty</label>
              <input
                type="number"
                min={1}
                value={rxQty}
                onChange={(e) => setRxQty(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Prescription Scan File (PDF, PNG, JPG · max 5 MB)</label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setRxFile(file);
                setRxFileName(file?.name || 'prescription_scan.pdf');
              }}
              className="text-xs text-light-on-surface-variant"
            />
            {rxFile ? (
              <span className="text-[11px] font-medium text-primary">
                Ready to preview: {rxFile.name} ({Math.round(rxFile.size / 1024)} KB)
              </span>
            ) : null}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Notes for Pharmacist</label>
            <textarea
              rows={2}
              value={rxNotes}
              onChange={(e) => setRxNotes(e.target.value)}
              placeholder="Allergies or preferred delivery window..."
              className="p-2.5 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRxModalOpen(false)}
              className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              Submit to Pharmacist Queue
            </button>
          </div>
        </form>
      </Modal>

      {/* Track Order Modal */}
      <Modal
        open={trackOpen}
        onClose={() => setTrackOpen(false)}
        title="Track Your Order"
        subtitle="Enter an order ID such as ORD-8492 or ORD-8491."
      >
        <div className="flex flex-col gap-4">
          <input
            value={trackId}
            onChange={(e) => setTrackId(e.target.value)}
            placeholder="Order ID..."
            className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant font-mono text-sm"
          />
          {trackedOrder ? (
            <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold">{trackedOrder.id}</span>
                <StatusBadge
                  variant={
                    trackedOrder.status === 'Completed' || trackedOrder.status === 'Delivered'
                      ? 'success'
                      : trackedOrder.status === 'In Transit'
                      ? 'info'
                      : 'warning'
                  }
                  label={trackedOrder.status}
                />
              </div>
              <p className="text-sm text-light-on-surface">{trackedOrder.customerName}</p>
              <p className="text-xs text-light-on-surface-variant tabular-nums">
                {trackedOrder.createdAt} · Total {formatCurrency(trackedOrder.total, currency)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-light-on-surface-variant">No matching order found.</p>
          )}
        </div>
      </Modal>

      {/* Footer Info Modal */}
      <Modal
        open={Boolean(infoModal)}
        onClose={() => setInfoModal(null)}
        title={`NexPharma — ${infoModal ?? ''}`}
      >
        <p className="text-sm text-light-on-surface-variant leading-relaxed">
          {infoModal === 'FAQs'
            ? 'Orders placed before 16:00 qualify for same-day courier dispatch. Prescription-only medicines are dispensed exclusively after licensed pharmacist approval.'
            : infoModal === 'Privacy'
            ? 'All uploaded prescriptions are encrypted in private storage with time-limited signed URLs and audited access logs.'
            : `NexPharma operates under License #${state.settings.licenseId}. All batch allocations strictly follow First Expired, First Out (FEFO) dispensing controls.`}
        </p>
      </Modal>
    </div>
  );
}
