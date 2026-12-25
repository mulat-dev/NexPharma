import React, { useMemo, useState, useEffect } from 'react';
import {
  PauseCircle,
  Calculator,
  Barcode as ScanBarcode,
  CheckCircle as CheckCircle2,
  Printer,
  SealCheck as BadgeCheck,
  Trash as Trash2,
  ArrowSquareOut as ExternalLink,
  Minus,
  Plus,
} from '@phosphor-icons/react';
import { BrandLogo } from '../components/BrandLogo';
import { LiveShiftTimer } from '../components/LiveClock';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import { ReceiptQrCode } from '../components/ReceiptQrCode';
import { buildVerifyReceiptUrl } from '../utils/receiptVerify';
import { useLanguage } from '../utils/i18n';
import type { CartItem, Order, PaymentMethod } from '../types';
import { currencySymbol, formatCurrency, getNowTimestamp } from '../utils/format';

type PosCategory = 'all' | 'rx' | 'pain' | 'antibiotics' | 'diabetes';

const INITIAL_CART: CartItem[] = [
  { productId: 'prod-amx', qty: 2 },
  { productId: 'prod-pcm', qty: 1 },
  { productId: 'prod-omp', qty: 1 },
];

export function PosView() {
  const {
    state,
    getProductStock,
    completePosSale,
    holdPosSale,
    removeHeldSale,
    toggleShift,
    posPreload,
    clearPosPreload,
    pushToast,
  } = usePharmacy();
  const { t } = useLanguage();

  const [barcodeQuery, setBarcodeQuery] = useState('');
  const [category, setCategory] = useState<PosCategory>('all');
  const [cart, setCart] = useState<CartItem[]>(INITIAL_CART);
  const [customerName, setCustomerName] = useState('Marcus Sterling');
  const [rxId, setRxId] = useState<string | undefined>('RX-9041');
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Card');
  const [paymentRef, setPaymentRef] = useState('');
  const [cashTendered, setCashTendered] = useState('');

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [receiptPaymentRef, setReceiptPaymentRef] = useState('');
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [heldModalOpen, setHeldModalOpen] = useState(false);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);

  const currency = state.settings.currency;

  useEffect(() => {
    if (posPreload) {
      setCustomerName(posPreload.customerName);
      setRxId(posPreload.rxId);
      setCart(posPreload.items);
      clearPosPreload();
    }
  }, [posPreload, clearPosPreload]);

  // Global keyboard-wedge USB/Bluetooth barcode scanner listener
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const now = Date.now();
      if (now - lastKeyTime > 120) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter' && buffer.length >= 4) {
        const scanned = buffer.trim();
        buffer = '';
        const match = state.products.find(
          (p) => p.barcode === scanned || p.sku.toLowerCase() === scanned.toLowerCase()
        );
        if (match) {
          addToCart(match.id);
          pushToast(`Barcode scanned: ${match.name}`, 'info');
        } else {
          pushToast(`No product matched barcode "${scanned}".`, 'warning');
        }
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const catalog = useMemo(() => {
    const q = barcodeQuery.trim().toLowerCase();
    return state.products.filter((p) => {
      if (category === 'rx' && !p.rxRequired) return false;
      if (category === 'pain' && p.category !== 'Pain & Fever') return false;
      if (category === 'antibiotics' && p.category !== 'Antibiotics') return false;
      if (category === 'diabetes' && p.category !== 'Diabetes Care') return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.includes(q)
        );
      }
      return true;
    });
  }, [state.products, barcodeQuery, category]);

  const addToCart = (productId: string) => {
    const stock = getProductStock(productId);
    if (stock.total <= 0) {
      pushToast('No eligible FEFO stock available for this item.', 'warning');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId);
      if (existing) {
        return prev.map((i) =>
          i.productId === productId ? { ...i, qty: Math.min(stock.total, i.qty + 1) } : i
        );
      }
      return [...prev, { productId, qty: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.productId === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const handleBarcodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && barcodeQuery.trim()) {
      const match = state.products.find(
        (p) =>
          p.barcode === barcodeQuery.trim() ||
          p.sku.toLowerCase() === barcodeQuery.trim().toLowerCase() ||
          p.name.toLowerCase().includes(barcodeQuery.trim().toLowerCase())
      );
      if (match) {
        addToCart(match.id);
        setBarcodeQuery('');
        pushToast(`Scanned & added ${match.name}.`, 'info');
      }
    }
  };

  const cartLines = useMemo(
    () =>
      cart
        .map((line) => {
          const product = state.products.find((p) => p.id === line.productId);
          if (!product) return null;
          const stock = getProductStock(product.id);
          return {
            ...line,
            product,
            batchNo: stock.earliestBatch?.batchNo ?? 'FEFO',
            lineTotal: product.price * line.qty,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [cart, state.products, getProductStock]
  );

  const subtotal = cartLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const safeDiscount = Math.min(Math.max(0, discount), subtotal);
  const tax = Number((((subtotal - safeDiscount) * state.settings.taxRate) / 100).toFixed(2));
  const totalDue = Number((subtotal - safeDiscount + tax).toFixed(2));
  const changeDue = cashTendered ? Math.max(0, Number(cashTendered) - totalDue) : 0;

  const hasRxItems = cartLines.some((l) => l.product.rxRequired);

  const handleCompleteSale = () => {
    if (cartLines.length === 0) {
      pushToast('Add at least one medicine to complete the sale.', 'warning');
      return;
    }
    const order = completePosSale({
      customerName,
      rxId,
      items: cart,
      discount: safeDiscount,
      paymentMethod,
    });
    if (order) {
      setReceiptOrder(order);
      setReceiptPaymentRef(paymentRef.trim());
      setReceiptOpen(true);
      setCart([]);
      setDiscount(0);
      setCashTendered('');
      setPaymentRef('');
      setRxId(undefined);
      setCustomerName('Walk-in Customer');
    }
  };

  const handleHoldSale = () => {
    if (cart.length === 0) {
      setHeldModalOpen(true);
      return;
    }
    holdPosSale({ customerName, rxId, items: cart, discount, paymentMethod });
    setCart([]);
    setDiscount(0);
    setCustomerName('Walk-in Customer');
    setRxId(undefined);
  };

  const handlePrintPreview = () => {
    if (!receiptOrder) {
      const previewOrder: Order = {
        id: 'POS-PREVIEW',
        channel: 'POS #1',
        branch: state.activeBranch,
        customerName,
        items: cartLines.map((l) => ({
          productId: l.productId,
          name: l.product.name,
          batchNo: l.batchNo,
          qty: l.qty,
          unitPrice: l.product.price,
        })),
        subtotal,
        discount: safeDiscount,
        tax,
        total: totalDue,
        paymentMethod,
        status: 'Completed',
        createdAt: getNowTimestamp(),
        rxId,
      };
      setReceiptOrder(previewOrder);
    }
    setReceiptOpen(true);
  };

  const shiftOrders = state.orders.filter((o) => o.channel.startsWith('POS'));
  const shiftSalesTotal = shiftOrders.reduce((sum, o) => sum + o.total, 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Shift Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Point of Sale
          </h1>
          <p className="text-sm text-light-on-surface-variant tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Shift #{state.shiftNumber} · Counter #1 ·{' '}
              {state.shiftOpen ? 'FEFO batch auto-allocation active' : 'Shift closed'}
            </span>
            <LiveShiftTimer shiftNumber={state.shiftNumber} shiftOpen={state.shiftOpen} />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleHoldSale}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-sm font-semibold whitespace-nowrap"
          >
            <PauseCircle className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Hold Sale{state.heldSales.length > 0 ? ` (${state.heldSales.length})` : ''}</span>
          </button>
          {state.heldSales.length > 0 && cart.length > 0 ? (
            <button
              type="button"
              onClick={() => setHeldModalOpen(true)}
              className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-lg bg-primary-container text-on-primary-container text-xs font-semibold"
            >
              Recall ({state.heldSales.length})
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setShiftModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-sm font-semibold whitespace-nowrap"
          >
            <Calculator className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>{state.shiftOpen ? 'Close Shift' : 'Open Shift'}</span>
          </button>
        </div>
      </div>

      {/* 12-Column POS Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Catalog & Scanner */}
        <section aria-label="Medicine Catalog and Barcode Scanner" className="xl:col-span-7 flex flex-col gap-4">
          <div className="bg-light-surface border border-light-outline-variant rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="relative flex items-center">
              <ScanBarcode className="w-5 h-5 text-primary absolute left-3 pointer-events-none" aria-hidden="true" />
              <label htmlFor="pos-barcode" className="sr-only">
                Scan barcode or search medicine
              </label>
              <input
                id="pos-barcode"
                type="search"
                value={barcodeQuery}
                onChange={(e) => setBarcodeQuery(e.target.value)}
                onKeyDown={handleBarcodeKeyDown}
                placeholder="Scan 1D/2D barcode or search medicine, generic, or SKU... (Enter to add)"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All Items'],
                  ['rx', 'Rx Required'],
                  ['pain', 'OTC Pain & Fever'],
                  ['antibiotics', 'Antibiotics'],
                  ['diabetes', 'Diabetes Care'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCategory(id)}
                  className={`min-h-[36px] px-3 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                    category === id
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container font-medium'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
            {catalog.slice(0, 8).map((product) => {
              const { total, earliestBatch } = getProductStock(product.id);
              const expShort = earliestBatch ? earliestBatch.expiryDate.slice(0, 7) : 'N/A';
              return (
                <article
                  key={product.id}
                  className="h-full bg-light-surface border border-light-outline-variant rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <h2 className="text-base font-semibold text-light-on-surface leading-snug">
                        {product.name}
                      </h2>
                      <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                        {earliestBatch?.batchNo ?? product.sku} · Exp {expShort}
                      </span>
                    </div>
                    <StatusBadge
                      variant={product.rxRequired ? 'warning' : 'success'}
                      label={product.rxRequired ? 'Rx' : 'OTC'}
                    />
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant">
                    <div className="flex flex-col">
                      <span className="text-base font-semibold text-light-on-surface tabular-nums">
                        {formatCurrency(product.price, currency)}
                      </span>
                      <span
                        className={`text-[13px] tabular-nums ${
                          total <= product.reorderThreshold ? 'text-on-warning-container' : 'text-light-on-surface-variant'
                        }`}
                      >
                        {total} {product.unitLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={total <= 0}
                      onClick={() => addToCart(product.id)}
                      className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary disabled:opacity-45 transition-colors text-sm font-semibold"
                    >
                      {t('pos.add', 'Add')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Right Column (5 cols): Active Cart & Checkout */}
        <aside
          aria-label="Active POS Cart"
          className="xl:col-span-5 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4 sticky top-[96px]"
        >
          <header className="flex items-center justify-between gap-2 pb-4 border-b border-light-outline-variant">
            <div className="flex flex-col min-w-0">
              <h2 className="text-xl font-semibold text-light-on-surface">{t('pos.currentSale', 'Current Sale')}</h2>
              <span className="text-[13px] text-light-on-surface-variant truncate">
                {customerName}
                {rxId ? ` · ${rxId}` : ''}
              </span>
            </div>
            {hasRxItems ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold shrink-0">
                <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Rx Verified</span>
              </span>
            ) : (
              <StatusBadge variant="neutral" label="OTC Sale" />
            )}
          </header>

          {cartLines.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-2 text-light-on-surface-variant">
              <p className="text-sm font-medium">{t('pos.emptyCart', 'Cart is empty')}</p>
              <p className="text-xs">Scan a barcode or click Add on any medicine card.</p>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-light-outline-variant max-h-[280px] overflow-y-auto">
              {cartLines.map((line) => (
                <li key={line.productId} className="py-3 flex items-center justify-between gap-2">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] font-medium text-light-on-surface truncate">
                      {line.product.name}
                    </span>
                    <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                      {line.batchNo} · {formatCurrency(line.product.price, currency)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex items-center border border-light-outline-variant rounded-lg bg-light-surface-container-low">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${line.product.name}`}
                        onClick={() => updateQty(line.productId, -1)}
                        className="w-8 h-8 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container rounded-l-lg"
                      >
                        <Minus className="w-3.5 h-3.5" weight="bold" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center text-[13px] font-medium tabular-nums">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${line.product.name}`}
                        onClick={() => updateQty(line.productId, 1)}
                        className="w-8 h-8 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container rounded-r-lg"
                      >
                        <Plus className="w-3.5 h-3.5" weight="bold" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold text-light-on-surface tabular-nums w-16 text-right">
                      {formatCurrency(line.lineTotal, currency)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Totals Summary */}
          <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-light-on-surface-variant">{t('pos.subtotal', 'Subtotal')}</span>
              <span className="text-light-on-surface tabular-nums">{formatCurrency(subtotal, currency)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="pos-discount" className="text-light-on-surface-variant">
                {t('pos.discount', 'Authorized Discount')}
              </label>
              <div className="flex items-center gap-1">
                <span className="text-xs text-light-on-surface-variant">{currencySymbol(currency)}</span>
                <input
                  id="pos-discount"
                  type="number"
                  min={0}
                  step="0.5"
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  className="w-20 text-right px-2 py-1 rounded border border-light-outline-variant text-sm tabular-nums bg-light-surface-container-low"
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-light-on-surface-variant tabular-nums">
                {t('pos.tax', 'Sales Tax')} ({state.settings.taxRate}%)
              </span>
              <span className="text-light-on-surface tabular-nums">{formatCurrency(tax, currency)}</span>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant">
              <span className="text-lg font-semibold text-light-on-surface">{t('pos.totalDue', 'Total Due')}</span>
              <span className="text-2xl font-bold text-primary tabular-nums">
                {formatCurrency(totalDue, currency)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface-variant">{t('pos.paymentMethod', 'Payment Method')}</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(['Card', 'Cash', 'Mobile', 'Insurance'] as PaymentMethod[]).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`min-h-[44px] px-2 rounded-lg border text-[13px] font-medium transition-colors ${
                    paymentMethod === method
                      ? 'border-primary bg-primary-container text-on-primary-container font-semibold'
                      : 'border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
            {paymentMethod === 'Cash' ? (
              <div className="flex items-center justify-between gap-3 pt-2 text-sm">
                <input
                  type="number"
                  step="0.01"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder="Cash tendered..."
                  className="flex-1 min-h-[38px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
                />
                <span className="text-xs font-semibold text-primary tabular-nums whitespace-nowrap">
                  Change: {formatCurrency(changeDue, currency)}
                </span>
              </div>
            ) : paymentMethod === 'Mobile' || paymentMethod === 'Card' ? (
              <div className="pt-2">
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder={
                    paymentMethod === 'Mobile'
                      ? 'Telebirr / CBE Birr ref (optional)'
                      : 'Card approval code (optional)'
                  }
                  className="w-full min-h-[38px] px-3 rounded-lg border border-light-outline-variant text-xs font-mono"
                />
              </div>
            ) : null}
          </div>

          {/* Primary Checkout & Receipt Actions */}
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={handleCompleteSale}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark transition-colors text-sm font-semibold tabular-nums"
            >
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              <span>{t('pos.completeSale', 'Complete Sale')} · {formatCurrency(totalDue, currency)}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPreview}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-sm font-semibold"
            >
              <Printer className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>{t('pos.printReceipt', 'Print 80mm Receipt')}</span>
            </button>
          </div>
        </aside>
      </div>

      {/* 80mm Receipt Preview Modal */}
      <Modal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        title="80mm Thermal Receipt"
        subtitle={receiptOrder ? `Receipt #${receiptOrder.id}` : ''}
        maxWidth="max-w-sm"
      >
        {receiptOrder ? (
          <div className="flex flex-col gap-4">
            <div className="bg-light-surface-container-low border border-dashed border-light-outline rounded-lg p-4 font-mono text-xs flex flex-col gap-2 text-light-on-surface">
              <div className="text-center pb-2 border-b border-dashed border-light-outline flex flex-col items-center gap-1">
                <BrandLogo variant="mark" size={38} />
                <p className="font-bold text-sm">{state.settings.pharmacyName}</p>
                <p>{receiptOrder.branch}</p>
                <p>Lic #{state.settings.licenseId}</p>
              </div>
              <div className="flex justify-between">
                <span>Order: {receiptOrder.id}</span>
                <span>{receiptOrder.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span>Customer:</span>
                <span>{receiptOrder.customerName}</span>
              </div>
              <div className="py-2 border-y border-dashed border-light-outline flex flex-col gap-1.5">
                {receiptOrder.items.map((item, idx) => (
                  <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2">
                    <span className="truncate">
                      {item.qty}x {item.name}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {formatCurrency(item.qty * item.unitPrice, currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(receiptOrder.subtotal, currency)}</span>
              </div>
              {receiptOrder.discount > 0 ? (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatCurrency(receiptOrder.discount, currency)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span>Tax ({state.settings.taxRate}%)</span>
                <span className="tabular-nums">{formatCurrency(receiptOrder.tax, currency)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-2 border-t border-dashed border-light-outline">
                <span>TOTAL</span>
                <span className="tabular-nums">{formatCurrency(receiptOrder.total, currency)}</span>
              </div>
              <div className="flex flex-col items-center gap-1.5 pt-3 mt-1 border-t border-dashed border-light-outline">
                {receiptPaymentRef ? (
                  <p className="text-[10px] font-mono text-light-on-surface-variant">
                    Ref: {receiptPaymentRef}
                  </p>
                ) : null}
                <ReceiptQrCode
                  size={118}
                  label={`QR code for receipt ${receiptOrder.id}`}
                  value={buildVerifyReceiptUrl(receiptOrder, state.settings, receiptPaymentRef)}
                />
                <span className="text-[10px] font-semibold tracking-wide uppercase text-light-on-surface-variant">
                  Scan to verify · {receiptOrder.id}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const url = buildVerifyReceiptUrl(receiptOrder, state.settings, receiptPaymentRef);
                    const hashPart = url.includes('#') ? url.slice(url.indexOf('#')) : '';
                    setReceiptOpen(false);
                    if (hashPart) window.location.hash = hashPart;
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:underline no-print"
                >
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  Open Verify Page
                </button>
              </div>
              <p className="text-center pt-1 text-[11px] text-light-on-surface-variant">
                Thank you for choosing NexPharma.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[42px] rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceiptOpen(false)}
                className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Held Sales Modal */}
      <Modal
        open={heldModalOpen}
        onClose={() => setHeldModalOpen(false)}
        title="Held Sales"
        subtitle="Recall a paused transaction back into the active register."
      >
        {state.heldSales.length === 0 ? (
          <p className="text-sm text-light-on-surface-variant py-6 text-center">No held sales right now.</p>
        ) : (
          <ul className="divide-y divide-light-outline-variant">
            {state.heldSales.map((held) => (
              <li key={held.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-primary font-semibold">{held.id} · {held.heldAt}</p>
                  <p className="text-sm font-medium text-light-on-surface">{held.customerName}</p>
                  <p className="text-xs text-light-on-surface-variant">{held.items.length} line items</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCart(held.items);
                      setCustomerName(held.customerName);
                      setRxId(held.rxId);
                      setDiscount(held.discount);
                      setPaymentMethod(held.paymentMethod);
                      removeHeldSale(held.id);
                      setHeldModalOpen(false);
                      pushToast(`Recalled ${held.id} to register.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                  >
                    Recall
                  </button>
                  <button
                    type="button"
                    onClick={() => removeHeldSale(held.id)}
                    aria-label={`Delete held sale ${held.id}`}
                    className="p-2 rounded-lg text-error hover:bg-error-container/50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {/* Shift Reconciliation Modal */}
      <Modal
        open={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        title={`Cashier Shift #${state.shiftNumber} Reconciliation`}
        subtitle={state.shiftOpen ? 'Review cash drawer summary before closing.' : 'Open a new cashier shift.'}
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
              <p className="text-xs text-light-on-surface-variant">Opening Float</p>
              <p className="text-lg font-bold tabular-nums">
                {formatCurrency(state.shiftOpeningFloat, currency)}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
              <p className="text-xs text-light-on-surface-variant">POS Sales Count</p>
              <p className="text-lg font-bold tabular-nums">{shiftOrders.length} orders</p>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-primary-container/50 border border-primary/20 flex items-center justify-between">
            <span className="text-sm font-medium text-on-primary-container">Recorded Drawer Total</span>
            <span className="text-lg font-bold text-primary tabular-nums">
              {formatCurrency(state.shiftOpeningFloat + shiftSalesTotal, currency)}
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShiftModalOpen(false)}
              className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                toggleShift();
                setShiftModalOpen(false);
              }}
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              {state.shiftOpen ? 'Close & Reconcile Shift' : 'Start New Shift'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
