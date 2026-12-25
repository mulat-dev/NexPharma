import React, { useState } from 'react';
import {
  ShieldCheck,
  Plus,
  DownloadSimple as Download,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import { downloadCsv } from '../utils/format';

export function ControlledLedgerView() {
  const { state, userProfile, addControlledLedgerEntry, pushToast } = usePharmacy();
  const [modalOpen, setModalOpen] = useState(false);

  const [productId, setProductId] = useState(state.products[0]?.id ?? '');
  const [batchNo, setBatchNo] = useState('');
  const [qtyDispensed, setQtyDispensed] = useState(1);
  const [patientName, setPatientName] = useState('');
  const [rxId, setRxId] = useState('');
  const [witnessName, setWitnessName] = useState('');
  const [notes, setNotes] = useState('');

  const handleExport = () => {
    const headers = ['Timestamp', 'Medicine', 'Batch', 'Qty', 'Patient', 'Rx ID', 'Pharmacist', 'Witness', 'Branch', 'Notes'];
    const rows = state.controlledLedger.map((e) => [
      e.createdAtLabel,
      e.medicine,
      e.batchNo,
      e.qtyDispensed,
      e.patientName,
      e.rxId,
      e.pharmacistName,
      e.witnessName,
      e.branch,
      e.notes,
    ]);
    downloadCsv('controlled-substance-ledger.csv', headers, rows);
    pushToast('Exported controlled substance inspection CSV.', 'info');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const product = state.products.find((p) => p.id === productId);
    if (!product || !patientName.trim() || !witnessName.trim()) return;
    addControlledLedgerEntry({
      productId: product.id,
      medicine: product.name,
      batchNo: batchNo.trim().toUpperCase(),
      qtyDispensed: Number(qtyDispensed),
      patientName: patientName.trim(),
      rxId: rxId.trim().toUpperCase(),
      pharmacistName: userProfile?.displayName ?? 'Pharmacist',
      witnessName: witnessName.trim(),
      notes: notes.trim(),
    });
    setModalOpen(false);
    setBatchNo('');
    setPatientName('');
    setRxId('');
    setWitnessName('');
    setNotes('');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Controlled Substance &amp; Compliance Ledger
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Immutable double-witness dispensing log required for regulated medication inspections.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg border border-light-outline-variant bg-light-surface hover:bg-light-surface-container text-sm font-semibold whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!productId && state.products[0]) setProductId(state.products[0].id);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold whitespace-nowrap"
          >
            <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Log Handover</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 p-4 rounded-xl bg-info-container/40 border border-info/20 text-xs text-on-info-container">
        <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>
          Entries in this ledger are enforced append-only in Firestore security rules. No user—including administrators—can modify or delete a recorded double-witness handover.
        </span>
      </div>

      <section className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Timestamp</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Medication / Batch</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Qty</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Patient / Rx</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Pharmacist</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Witness</th>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {state.controlledLedger.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-light-on-surface-variant">
                    No controlled substance handovers logged yet.
                  </td>
                </tr>
              ) : (
                state.controlledLedger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-3 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                      {entry.createdAtLabel}
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-sm font-medium text-light-on-surface">{entry.medicine}</p>
                      <p className="text-xs font-mono text-light-on-surface-variant">{entry.batchNo || '—'}</p>
                    </td>
                    <td className="px-3 py-3 text-sm font-semibold tabular-nums text-right">{entry.qtyDispensed}</td>
                    <td className="px-3 py-3">
                      <p className="text-sm text-light-on-surface">{entry.patientName}</p>
                      <p className="text-xs font-mono text-primary">{entry.rxId || '—'}</p>
                    </td>
                    <td className="px-3 py-3 text-sm text-light-on-surface-variant">{entry.pharmacistName}</td>
                    <td className="px-3 py-3 text-sm text-light-on-surface font-medium">{entry.witnessName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge variant="success" icon="check" label="Sealed" />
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
        title="Log Double-Witness Dispensing"
        subtitle="Creates a permanent immutable record in the controlled substance ledger."
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Controlled Medication</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
            >
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Batch No.</label>
              <input
                type="text"
                required
                placeholder="INS-2720"
                value={batchNo}
                onChange={(e) => setBatchNo(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm font-mono"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Qty Dispensed</label>
              <input
                type="number"
                min={1}
                required
                value={qtyDispensed}
                onChange={(e) => setQtyDispensed(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Patient Name</label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Prescription ID</label>
              <input
                type="text"
                placeholder="RX-9041"
                value={rxId}
                onChange={(e) => setRxId(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Second Witness Name (Required)</label>
            <input
              type="text"
              required
              placeholder="e.g., Dr. Alan Mercer"
              value={witnessName}
              onChange={(e) => setWitnessName(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Verification Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              Seal &amp; Log
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
