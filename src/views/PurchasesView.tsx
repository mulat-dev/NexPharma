import React, { useMemo, useState } from 'react';
import {
  Plus,
  Package as PackageCheck,
  TrendDown as TrendingDown,
  Sparkle as Sparkles,
  Clock,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import { formatCurrency } from '../utils/format';

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, days));
  return d.toISOString().slice(0, 10);
}

export function PurchasesView() {
  const { state, createPurchaseOrder, receivePurchaseOrder, getProductStock } = usePharmacy();
  const [modalOpen, setModalOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id ?? '');
  const [productId, setProductId] = useState(state.products[0]?.id ?? '');
  const [qty, setQty] = useState(100);
  const [expectedDate, setExpectedDate] = useState(addDaysIso(5));

  const currency = state.settings.currency;
  const totalBalanceDue = state.suppliers.reduce((sum, s) => sum + s.balanceDue, 0);

  const preferredSupplier = useMemo(() => {
    const active = state.suppliers.filter((s) => s.status === 'Active');
    const pool = active.length > 0 ? active : state.suppliers;
    return [...pool].sort((a, b) => a.leadTimeDays - b.leadTimeDays)[0] ?? null;
  }, [state.suppliers]);

  const forecastRows = useMemo(() => {
    return state.products
      .map((product) => {
        const { total: available } = getProductStock(product.id);
        const openPoQty = state.purchaseOrders
          .filter((po) => po.productId === product.id && po.status !== 'Received')
          .reduce((sum, po) => sum + po.qty, 0);
        const unitsSoldRecent = state.orders.reduce((sum, order) => {
          const hit = order.items
            .filter((i) => i.productId === product.id)
            .reduce((s, i) => s + i.qty, 0);
          return sum + hit;
        }, 0);
        // Deterministic daily burn estimate based on observed orders and reorder threshold
        const baselineBurn = Math.max(1, Math.round(product.reorderThreshold / 14));
        const dailyBurn = Math.max(baselineBurn, Math.round(unitsSoldRecent / 7));
        const daysOfCover = Math.floor((available + openPoQty) / dailyBurn);
        const targetStock = Math.max(product.reorderThreshold * 2, dailyBurn * 21);
        const recommendedQty = Math.max(0, targetStock - (available + openPoQty));
        const needsReorder = available + openPoQty <= product.reorderThreshold * 1.25 || daysOfCover <= 14;
        return {
          product,
          available,
          openPoQty,
          dailyBurn,
          daysOfCover,
          recommendedQty,
          needsReorder,
        };
      })
      .sort((a, b) => a.daysOfCover - b.daysOfCover);
  }, [state.products, state.purchaseOrders, state.orders, getProductStock]);

  const alertRows = forecastRows.filter((r) => r.needsReorder).slice(0, 6);

  const handleDraftReorder = (row: (typeof forecastRows)[number]) => {
    if (!preferredSupplier) return;
    const orderQty = Math.max(row.product.reorderThreshold || 20, row.recommendedQty || 50);
    createPurchaseOrder({
      supplierId: preferredSupplier.id,
      productId: row.product.id,
      qty: orderQty,
      expectedDate: addDaysIso(preferredSupplier.leadTimeDays),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createPurchaseOrder({ supplierId, productId, qty: Number(qty), expectedDate });
    setModalOpen(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Purchases &amp; Suppliers
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Vendor balances, open purchase orders, and direct receiving into the FEFO batch ledger.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-[18px] h-[18px]" />
          <span>New Purchase Order</span>
        </button>
      </div>

      {/* Suppliers Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {state.suppliers.map((s) => (
          <article
            key={s.id}
            className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3"
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-light-on-surface">{s.name}</h2>
                <StatusBadge variant="success" label={s.status} />
              </div>
              <p className="text-xs text-light-on-surface-variant">
                {s.contactName} · Lead time {s.leadTimeDays}d
              </p>
            </div>
            <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between text-sm">
              <span className="text-light-on-surface-variant">Balance Due</span>
              <span className="font-semibold text-light-on-surface tabular-nums">
                {formatCurrency(s.balanceDue, currency)}
              </span>
            </div>
          </article>
        ))}
      </section>

      {/* Smart Forecasting & Auto-Reorder */}
      <section className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <header className="p-6 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-semibold text-light-on-surface">
                Smart Forecasting &amp; Reorder Alerts
              </h2>
              <p className="text-[13px] text-light-on-surface-variant">
                Days-of-cover projections for {state.activeBranch} with one-click draft purchase orders.
                {preferredSupplier ? (
                  <span className="ml-1 font-medium text-light-on-surface">
                    Fastest active vendor: {preferredSupplier.name} ({preferredSupplier.leadTimeDays}d lead).
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning-container text-on-warning-container text-xs font-semibold tabular-nums">
            <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
            {alertRows.length} items needing reorder
          </span>
        </header>

        {alertRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-light-on-surface-variant">
            All stocked products currently exceed their reorder coverage window.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Medicine</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Available</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Open PO</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Daily Burn</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Days Cover</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Est. Cost</th>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Reorder</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {alertRows.map((row) => {
                  const orderQty = Math.max(row.product.reorderThreshold || 20, row.recommendedQty || 50);
                  const estCost = orderQty * row.product.costPrice;
                  return (
                    <tr key={row.product.id} className="hover:bg-light-surface-container-low">
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-light-on-surface whitespace-nowrap">
                            {row.product.name}
                          </span>
                          <span className="font-mono text-xs text-light-on-surface-variant">
                            Threshold: {row.product.reorderThreshold} {row.product.unitLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-sm tabular-nums text-right font-semibold">
                        {row.available}
                      </td>
                      <td className="px-3 py-3 text-sm tabular-nums text-right text-light-on-surface-variant">
                        {row.openPoQty}
                      </td>
                      <td className="px-3 py-3 text-sm tabular-nums text-right text-light-on-surface-variant">
                        {row.dailyBurn}/day
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                            row.daysOfCover <= 5
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {row.daysOfCover}d
                        </span>
                      </td>
                      <td className="px-3 py-3 text-sm tabular-nums text-right font-medium">
                        {formatCurrency(estCost, currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={!preferredSupplier}
                          onClick={() => handleDraftReorder(row)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-45 text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Draft PO ({orderQty})
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Purchase Orders Table */}
      <section className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <header className="p-6 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-light-on-surface">Purchase Orders</h2>
            <p className="text-[13px] text-light-on-surface-variant tabular-nums">
              Total vendor payables: {formatCurrency(totalBalanceDue, currency)}
            </p>
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">PO No.</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Supplier</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Medicine</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Qty</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Total</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Expected</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Status</th>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {state.purchaseOrders.map((po) => (
                <tr key={po.id} className="hover:bg-light-surface-container-low">
                  <td className="px-4 py-3 font-mono text-xs font-medium">{po.id}</td>
                  <td className="px-3 py-3 text-sm text-light-on-surface-variant whitespace-nowrap">{po.supplierName}</td>
                  <td className="px-3 py-3 text-sm font-medium whitespace-nowrap">{po.medicine}</td>
                  <td className="px-3 py-3 text-sm tabular-nums text-right">{po.qty}</td>
                  <td className="px-3 py-3 text-sm font-semibold tabular-nums text-right">
                    {formatCurrency(po.total, currency)}
                  </td>
                  <td className="px-3 py-3 text-sm tabular-nums text-light-on-surface-variant whitespace-nowrap">
                    {po.expectedDate}
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge
                      variant={
                        po.status === 'Received'
                          ? 'success'
                          : po.status === 'In Transit'
                          ? 'info'
                          : 'warning'
                      }
                      label={po.status}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {po.status !== 'Received' ? (
                      <button
                        type="button"
                        onClick={() => receivePurchaseOrder(po.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Receive Stock
                      </button>
                    ) : (
                      <span className="text-xs text-light-on-surface-variant">Logged</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Purchase Order"
        subtitle={`Deliver to: ${state.activeBranch}`}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Supplier</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
            >
              {state.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Lead {s.leadTimeDays}d)
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Medicine</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
            >
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatCurrency(p.costPrice, currency)}/unit
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Order Quantity</label>
              <input
                type="number"
                min={1}
                required
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Expected Date</label>
              <input
                type="date"
                required
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              Issue PO
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
