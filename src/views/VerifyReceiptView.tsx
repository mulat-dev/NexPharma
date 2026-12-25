import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  SealCheck as BadgeCheck,
  ArrowLeft,
  ShieldCheck,
  Receipt,
  Calendar,
  CreditCard,
  Buildings as Building2,
  SpinnerGap as Loader2,
  CheckCircle as CheckCircle2,
} from '@phosphor-icons/react';
import { BrandLogo } from '../components/BrandLogo';
import { db } from '../firebase';
import { usePharmacy } from '../context/PharmacyContext';
import { formatCurrency } from '../utils/format';
import { parseVerifyHash } from '../utils/receiptVerify';
import type { Order } from '../types';

export function VerifyReceiptView({
  hash,
  onClose,
}: {
  hash: string;
  onClose: () => void;
}) {
  const { authUser, isStaff } = usePharmacy();
  const parsed = parseVerifyHash(hash);

  const [dbOrder, setDbOrder] = useState<Order | null>(null);
  const [checkingDb, setCheckingDb] = useState(false);

  useEffect(() => {
    if (!parsed || !authUser) return;
    let active = true;
    setCheckingDb(true);
    getDoc(doc(db, 'orders', parsed.orderId))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data();
        setDbOrder({
          id: snap.id,
          channel: data.channel,
          branch: data.branch,
          customerName: data.customerName,
          items: data.items ?? [],
          subtotal: Number(data.subtotal ?? 0),
          discount: Number(data.discount ?? 0),
          tax: Number(data.tax ?? 0),
          total: Number(data.total ?? 0),
          paymentMethod: data.paymentMethod,
          status: data.status,
          createdAt: String(data.createdAtLabel ?? ''),
          rxId: data.rxId,
        });
      })
      .catch(() => {
        // Non-owner / unauthenticated viewers safely rely on the signed QR payload summary
      })
      .finally(() => {
        if (active) setCheckingDb(false);
      });
    return () => {
      active = false;
    };
  }, [parsed?.orderId, authUser]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!parsed) {
    return (
      <div className="min-h-screen bg-light-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-light-surface border border-light-outline-variant rounded-2xl p-6 text-center flex flex-col gap-4">
          <h1 className="text-lg font-bold text-light-on-surface">Invalid Receipt Link</h1>
          <p className="text-sm text-light-on-surface-variant">
            This QR verification link is missing a valid receipt reference.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold"
          >
            Return to NexPharma
          </button>
        </div>
      </div>
    );
  }

  const totalNum = dbOrder ? dbOrder.total : Number(parsed.total) || 0;
  const displayBranch = dbOrder ? dbOrder.branch : parsed.branch;
  const displayDate = dbOrder ? dbOrder.createdAt : parsed.date;
  const displayPayment = dbOrder ? dbOrder.paymentMethod : parsed.paymentMethod;
  const displayItemCount = dbOrder
    ? dbOrder.items.reduce((s, i) => s + i.qty, 0)
    : parsed.itemCount;

  return (
    <div className="min-h-screen bg-light-background flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full flex flex-col gap-4">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-dark self-start"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to App</span>
        </button>

        <article className="bg-light-surface border border-light-outline-variant rounded-2xl shadow-sm overflow-hidden">
          <header className="bg-primary text-on-primary p-6 flex flex-col items-center text-center gap-2">
            <span className="w-14 h-14 rounded-2xl bg-white shadow-sm flex items-center justify-center p-1.5">
              <BrandLogo variant="mark" size={44} />
            </span>
            <h1 className="text-xl font-bold tracking-tight">{parsed.pharmacyName}</h1>
            <p className="text-xs opacity-90">
              {parsed.licenseId ? `Licensed Branch · Lic #${parsed.licenseId}` : 'Official Receipt Verification'}
            </p>
          </header>

          <div className="p-6 flex flex-col gap-5">
            {/* Verification Status Banner */}
            <div className="p-3.5 rounded-xl bg-primary-container/60 border border-primary/25 flex items-center gap-3">
              {checkingDb ? (
                <Loader2 className="w-5 h-5 animate-spin text-primary shrink-0" aria-hidden="true" />
              ) : dbOrder ? (
                <BadgeCheck className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
              )}
              <div className="flex flex-col">
                <span className="text-sm font-bold text-on-primary-container">
                  {dbOrder
                    ? 'Database Verified Receipt'
                    : checkingDb
                    ? 'Cross-checking live ledger...'
                    : 'QR Receipt Summary Verified'}
                </span>
                <span className="text-xs text-light-on-surface-variant">
                  {dbOrder
                    ? `Matched live Firestore record · Status: ${dbOrder.status}`
                    : 'No private customer data exposed on public scan.'}
                </span>
              </div>
            </div>

            {/* Key Receipt Facts */}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <span className="text-[11px] font-semibold text-light-on-surface-variant flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5" aria-hidden="true" /> Receipt #
                </span>
                <span className="font-mono font-bold text-light-on-surface">{parsed.orderId}</span>
              </div>
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <span className="text-[11px] font-semibold text-light-on-surface-variant flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" aria-hidden="true" /> Payment
                </span>
                <span className="font-semibold text-light-on-surface">{displayPayment}</span>
              </div>
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <span className="text-[11px] font-semibold text-light-on-surface-variant flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" /> Branch
                </span>
                <span className="text-xs font-semibold text-light-on-surface">{displayBranch}</span>
              </div>
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <span className="text-[11px] font-semibold text-light-on-surface-variant flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Issued
                </span>
                <span className="text-xs font-semibold text-light-on-surface tabular-nums">
                  {displayDate || 'Recorded'}
                </span>
              </div>
            </div>

            {parsed.ref ? (
              <div className="px-3 py-2 rounded-lg bg-info-container text-on-info-container text-xs flex items-center justify-between gap-2">
                <span className="font-medium">Transaction Reference</span>
                <span className="font-mono font-bold">{parsed.ref}</span>
              </div>
            ) : null}

            {/* Live Items (when authenticated staff/owner) */}
            {dbOrder ? (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-light-on-surface-variant">
                  Dispensed Items {isStaff ? `(${dbOrder.customerName})` : ''}
                </span>
                <ul className="divide-y divide-light-outline-variant border border-light-outline-variant rounded-xl overflow-hidden">
                  {dbOrder.items.map((item, idx) => (
                    <li
                      key={`${item.productId}-${idx}`}
                      className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-light-surface"
                    >
                      <span className="font-medium text-light-on-surface">
                        {item.qty}&times; {item.name}
                      </span>
                      <span className="tabular-nums text-light-on-surface-variant">
                        {formatCurrency(item.qty * item.unitPrice, parsed.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : displayItemCount > 0 ? (
              <p className="text-xs text-light-on-surface-variant flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                Total dispensed quantity: <strong className="tabular-nums">{displayItemCount}</strong> unit(s)
              </p>
            ) : null}

            {/* Total */}
            <div className="pt-4 border-t border-dashed border-light-outline flex items-center justify-between">
              <span className="text-sm font-semibold text-light-on-surface-variant">Total Paid</span>
              <span className="text-2xl font-bold text-primary tabular-nums">
                {formatCurrency(totalNum, parsed.currency)}
              </span>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
