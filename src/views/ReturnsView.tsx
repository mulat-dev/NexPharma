import React, { useState } from 'react';
import {
  Plus,
  ArrowCounterClockwise as RotateCcw,
  CheckCircle as CheckCircle2,
  Trash as Trash2,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import type { StockReturnType } from '../types';
import { formatCurrency } from '../utils/format';

export function ReturnsView() {
  const { state, recordStockReturn, updateStockReturnStatus } = usePharmacy();
  const [modalOpen, setModalOpen] = useState(false);

  const [type, setType] = useState<StockReturnType>('Waste Write-Off');
  const [batchId, setBatchId] = useState(state.batches[0]?.id ?? '');
  const [orderId, setOrderId] = useState('');
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState('');

  const currency = state.settings.currency;
  const totalWriteOffValue = state.stockReturns
    .filter((r) => r.type === 'Waste Write-Off')
    .reduce((sum, r) => sum + r.amount, 0);
  const totalRefundValue = state.stockReturns
    .filter((r) => r.type === 'Customer Refund')
    .reduce((sum, r) => sum + r.amount, 0);
  const totalRmaValue = state.stockReturns
    .filter((r) => r.type === 'Supplier RMA')
    .reduce((sum, r) => sum + r.amount, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedBatch = state.batches.find((b) => b.id === batchId) ?? state.batches[0];
    if (!selectedBatch || !reason.trim()) return;
    recordStockReturn({
      type,
      batchId: selectedBatch.id,
      batchNo: selectedBatch.batchNo,
      orderId: orderId.trim(),
      productId: selectedBatch.productId,
      medicine: selectedBatch.medicine,
      qty: Number(qty),
      amount: Number((Number(qty) * selectedBatch.unitCost).toFixed(2)),
      reason: reason.trim(),
      status: 'Recorded',
    });
    setModalOpen(false);
    setReason('');
    setQty(1);
    setOrderId('');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Returns, Refunds &amp; Waste Write-Offs
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Log expired/damaged disposals (auto-deducted from batch stock), customer refunds, and supplier RMAs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!batchId && state.batches[0]) setBatchId(state.batches[0].id);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Record Return / Write-Off</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Waste Write-Offs</p>
            <p className="text-2xl font-bold text-error tabular-nums mt-1">{formatCurrency(totalWriteOffValue, currency)}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-error-container text-error flex items-center justify-center">
            <Trash2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </article>
        <article className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Customer Refunds</p>
            <p className="text-2xl font-bold text-warning tabular-nums mt-1">{formatCurrency(totalRefundValue, currency)}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-warning-container text-on-warning-container flex items-center justify-center">
            <RotateCcw className="w-5 h-5" aria-hidden="true" />
          </span>
        </article>
        <article className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Supplier RMAs</p>
            <p className="text-2xl font-bold text-info tabular-nums mt-1">{formatCurrency(totalRmaValue, currency)}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-info-container text-on-info-container flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </article>
      </div>

      <section className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Date</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Type</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Medicine / Batch</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Qty</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Value</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Reason</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Status</th>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {state.stockReturns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-light-on-surface-variant">
                    No returns or waste write-offs recorded yet.
                  </td>
                </tr>
              ) : (
                state.stockReturns.map((r) => (
                  <tr key={r.id} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-3 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                      {r.createdAtLabel}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <StatusBadge
                        variant={r.type === 'Waste Write-Off' ? 'error' : r.type === 'Customer Refund' ? 'warning' : 'info'}
                        label={r.type}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-sm font-medium text-light-on-surface">{r.medicine}</p>
                      <p className="text-xs font-mono text-light-on-surface-variant">{r.batchNo}</p>
                    </td>
                    <td className="px-3 py-3 text-sm tabular-nums text-right">{r.qty}</td>
                    <td className="px-3 py-3 text-sm font-semibold tabular-nums text-right">
                      {formatCurrency(r.amount, currency)}
                    </td>
                    <td className="px-3 py-3 text-xs text-light-on-surface-variant max-w-xs">{r.reason}</td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        variant={r.status === 'Closed' ? 'success' : r.status === 'Approved' ? 'info' : 'warning'}
                        label={r.status}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {r.status === 'Recorded' ? (
                        <button
                          type="button"
                          onClick={() => updateStockReturnStatus(r.id, 'Approved')}
                          className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container text-xs font-semibold hover:bg-primary hover:text-on-primary"
                        >
                          Approve
                        </button>
                      ) : r.status === 'Approved' ? (
                        <button
                          type="button"
                          onClick={() => updateStockReturnStatus(r.id, 'Closed')}
                          className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container"
                        >
                          Close
                        </button>
                      ) : (
                        <span className="text-xs text-light-on-surface-variant">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Return / Waste Write-Off"
        subtitle="Waste write-offs automatically deduct units from the selected batch."
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Entry Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as StockReturnType)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
            >
              <option value="Waste Write-Off">Waste Write-Off (Expired / Damaged)</option>
              <option value="Customer Refund">Customer Refund</option>
              <option value="Supplier RMA">Supplier RMA</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Batch</label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
            >
              {state.batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.medicine} · {b.batchNo} ({b.physical} on hand)
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Quantity</label>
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
              <label className="text-[13px] font-medium">Order Ref (Optional)</label>
              <input
                type="text"
                placeholder="ORD-8492"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Reason / Disposal Notes</label>
            <textarea
              rows={2}
              required
              placeholder="Document expiry, cold-chain excursion, or customer return reason."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="p-3 rounded-lg border border-light-outline-variant text-sm"
            />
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
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold"
            >
              Save Record
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
