import { useMemo, useState, useEffect } from 'react';
import {
  LockKey as Lock,
  FileText,
  Eye,
  SealCheck as BadgeCheck,
  ShoppingCart,
  Warning as AlertTriangle,
  ShieldCheck,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { checkPatientSafetyAlerts } from '../services/firestoreService';
import { getRxAttachment, type StoredRxAttachment } from '../utils/rxAttachmentStore';
import { Modal, StatusBadge } from '../components/UiPrimitives';

type QueueFilter = 'pending' | 'all';

export function PrescriptionsView() {
  const {
    state,
    pendingRxCount,
    updateRxStatus,
    toggleRxItemChecked,
    loadRxIntoPos,
  } = usePharmacy();

  const [queueFilter, setQueueFilter] = useState<QueueFilter>('pending');
  const [selectedId, setSelectedId] = useState<string>(state.prescriptions[0]?.id ?? '');
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [scanOpen, setScanOpen] = useState(false);
  const [scanAttachment, setScanAttachment] = useState<StoredRxAttachment | null>(null);

  const visibleQueue = useMemo(
    () =>
      state.prescriptions.filter((p) =>
        queueFilter === 'pending'
          ? p.status === 'Pending' || p.status === 'Under Review'
          : true
      ),
    [state.prescriptions, queueFilter]
  );

  const activeRx =
    state.prescriptions.find((p) => p.id === selectedId) ?? visibleQueue[0] ?? state.prescriptions[0] ?? null;

  const matchedPatient = useMemo(() => {
    if (!activeRx) return undefined;
    const target = activeRx.patientName.trim().toLowerCase();
    return state.patients.find((p) => p.fullName.trim().toLowerCase() === target);
  }, [activeRx, state.patients]);

  const safetyAlerts = useMemo(() => {
    if (!activeRx) return [];
    return checkPatientSafetyAlerts(
      matchedPatient,
      activeRx.items.map((item) => item.name)
    );
  }, [activeRx, matchedPatient]);

  useEffect(() => {
    if (activeRx) {
      setNotesDraft(activeRx.notes);
    }
  }, [activeRx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!scanOpen || !activeRx) {
      setScanAttachment(null);
      return;
    }
    let mounted = true;
    getRxAttachment(activeRx.id).then((att) => {
      if (mounted) setScanAttachment(att);
    });
    return () => {
      mounted = false;
    };
  }, [scanOpen, activeRx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAction = (status: 'Approved' | 'Clarify' | 'Rejected') => {
    if (!activeRx) return;
    updateRxStatus(activeRx.id, status, notesDraft);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Prescription Review Queue
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Licensed pharmacist verification for online submissions and Rx-restricted dispensing.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-info-container text-on-info-container text-xs font-semibold self-start sm:self-auto whitespace-nowrap">
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Private Encrypted Storage · Audited Access</span>
        </span>
      </div>

      {/* 12-Column Split: Queue List (5 cols) + Active Verification Workspace (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Pending Prescriptions"
          className="xl:col-span-5 bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm flex flex-col"
        >
          <header className="p-4 border-b border-light-outline-variant flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-light-on-surface tabular-nums">
              {queueFilter === 'pending' ? `Pending Review (${pendingRxCount})` : `All Prescriptions (${state.prescriptions.length})`}
            </h2>
            <div className="flex items-center gap-1 bg-light-surface-container-low p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setQueueFilter('pending')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  queueFilter === 'pending'
                    ? 'bg-light-surface text-light-on-surface shadow-sm'
                    : 'text-light-on-surface-variant'
                }`}
              >
                Pending
              </button>
              <button
                type="button"
                onClick={() => setQueueFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  queueFilter === 'all'
                    ? 'bg-light-surface text-light-on-surface shadow-sm'
                    : 'text-light-on-surface-variant'
                }`}
              >
                All
              </button>
            </div>
          </header>

          {visibleQueue.length === 0 ? (
            <div className="p-8 text-center text-sm text-light-on-surface-variant">
              Queue cleared. Switch to &ldquo;All&rdquo; to inspect reviewed prescriptions.
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-light-outline-variant">
              {visibleQueue.map((rx) => {
                const isSelected = activeRx?.id === rx.id;
                return (
                  <li key={rx.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(rx.id)}
                      className={`w-full p-4 flex flex-col gap-1 text-left transition-colors ${
                        isSelected
                          ? 'bg-primary-container/60'
                          : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span
                          className={`font-mono text-xs font-medium ${
                            isSelected ? 'text-on-primary-container' : 'text-light-on-surface-variant'
                          }`}
                        >
                          {rx.id} · {rx.orderId ?? rx.source}
                        </span>
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            rx.status === 'Approved'
                              ? 'text-primary'
                              : rx.status === 'Rejected'
                              ? 'text-error'
                              : isSelected && rx.isUrgent
                              ? 'text-on-error-container'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          {rx.status === 'Pending' || rx.status === 'Under Review' ? rx.submittedAgo : rx.status}
                        </span>
                      </div>
                      <span className="text-sm font-semibold text-light-on-surface">{rx.patientName}</span>
                      <span className="text-[13px] text-light-on-surface-variant">{rx.summary}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right Verification Panel */}
        <section
          aria-label="Selected Prescription Details"
          className="xl:col-span-7 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-5"
        >
          {!activeRx ? (
            <div className="py-12 text-center text-sm text-light-on-surface-variant">
              Select a prescription from the queue to review.
            </div>
          ) : (
            <>
              <header className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-light-outline-variant">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-semibold text-light-on-surface">{activeRx.patientName}</h2>
                    <span className="font-mono text-xs bg-light-surface-container px-2 py-0.5 rounded text-light-on-surface">
                      {activeRx.id}
                    </span>
                  </div>
                  <span className="text-[13px] text-light-on-surface-variant">
                    Prescriber: {activeRx.prescriber} (Lic #{activeRx.prescriberLicense}) · Issued {activeRx.issuedDate}
                  </span>
                </div>
                <StatusBadge
                  variant={
                    activeRx.status === 'Approved'
                      ? 'success'
                      : activeRx.status === 'Rejected'
                      ? 'error'
                      : 'warning'
                  }
                  icon={
                    activeRx.status === 'Approved'
                      ? 'check'
                      : activeRx.status === 'Rejected'
                      ? 'ban'
                      : 'clock'
                  }
                  label={activeRx.status}
                />
              </header>

              {/* Clinical Allergy & Patient Profile Check */}
              {safetyAlerts.length > 0 ? (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-error-container border border-error/30 text-on-error-container flex items-start gap-3"
                >
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-error" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-bold">
                      Clinical Safety Alert ({safetyAlerts.length})
                    </span>
                    <ul className="list-disc pl-4 text-xs flex flex-col gap-0.5">
                      {safetyAlerts.map((alert) => (
                        <li key={alert}>{alert}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : matchedPatient ? (
                <div className="p-3.5 rounded-xl bg-primary-container/40 border border-primary/20 text-light-on-surface flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-on-primary-container">
                      Safety check clear
                    </span>
                    <span className="text-light-on-surface-variant">
                      · Allergies:{' '}
                      {matchedPatient.allergies.length > 0
                        ? matchedPatient.allergies.join(', ')
                        : 'None recorded'}
                    </span>
                  </div>
                  {matchedPatient.insuranceProvider ? (
                    <span className="font-medium text-light-on-surface-variant">
                      Insurance: {matchedPatient.insuranceProvider}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {/* Private Prescription Document Box */}
              <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-lg bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[13px] font-medium text-light-on-surface">
                      {activeRx.scanFileName}
                    </span>
                    <span className="text-xs text-light-on-surface-variant">
                      Private S3 bucket · Time-limited signed URL (15m TTL)
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScanOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-lg bg-light-surface text-primary border border-light-outline-variant hover:bg-primary-container transition-colors text-[13px] font-semibold"
                >
                  <Eye className="w-4 h-4" aria-hidden="true" />
                  <span>Inspect Scan</span>
                </button>
              </div>

              {/* Prescribed Items Verification */}
              <div className="flex flex-col gap-2">
                <h3 className="text-[13px] font-medium text-light-on-surface-variant">
                  Eligible Items &amp; FEFO Batch Allocation
                </h3>
                <div className="border border-light-outline-variant rounded-xl divide-y divide-light-outline-variant">
                  {activeRx.items.map((item) => (
                    <label
                      key={item.productId}
                      className="p-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-light-surface-container-low/60"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={() => toggleRxItemChecked(activeRx.id, item.productId)}
                          className="w-5 h-5 rounded border-light-outline text-primary focus:ring-primary"
                        />
                        <div className="flex flex-col">
                          <span className="text-[13px] font-medium text-light-on-surface">
                            {item.name} · Qty {item.qty}
                          </span>
                          <span className="font-mono text-xs text-light-on-surface-variant">
                            Batch {item.batchNo} ({item.available} avail)
                          </span>
                        </div>
                      </div>
                      <span className="text-[13px] font-semibold text-primary tabular-nums">
                        {item.available >= item.qty ? 'In Stock' : 'Partial'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Pharmacist Review Notes */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="rx-notes" className="text-[13px] font-medium text-light-on-surface">
                  Pharmacist Dispensing Note
                </label>
                <textarea
                  id="rx-notes"
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Optional clinical verification or dosage counseling note..."
                  className="w-full p-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Action Buttons */}
              <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-light-outline-variant">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAction('Rejected')}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-error text-on-error hover:opacity-90 transition-opacity text-sm font-semibold"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction('Clarify')}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-sm font-semibold"
                  >
                    Clarify
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeRx.status === 'Approved' ? (
                    <button
                      type="button"
                      onClick={() => loadRxIntoPos(activeRx)}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary transition-colors text-sm font-semibold"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      <span>Load in POS</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleAction('Approved')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-lg bg-primary text-on-primary hover:bg-primary-dark transition-colors text-sm font-semibold"
                  >
                    <BadgeCheck className="w-[18px] h-[18px]" aria-hidden="true" />
                    <span>Approve &amp; Authorize Dispense</span>
                  </button>
                </div>
              </footer>
            </>
          )}
        </section>
      </div>

      {/* Simulated Secure Prescription Scan Preview Modal */}
      <Modal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        title={activeRx ? `Signed Prescription Scan — ${activeRx.id}` : 'Prescription Scan'}
        subtitle="Audit-logged private preview · Expires in 14:58"
        maxWidth="max-w-xl"
      >
        {activeRx ? (
          <div className="flex flex-col gap-4">
            {scanAttachment ? (
              <div className="border border-light-outline-variant rounded-xl overflow-hidden bg-light-surface-container-low flex flex-col">
                <div className="px-4 py-2 bg-primary-container/50 border-b border-light-outline-variant flex items-center justify-between text-xs">
                  <span className="font-semibold text-on-primary-container truncate">
                    Uploaded File: {scanAttachment.fileName}
                  </span>
                  <span className="text-light-on-surface-variant shrink-0 tabular-nums">
                    {Math.round(scanAttachment.size / 1024)} KB
                  </span>
                </div>
                {scanAttachment.mimeType === 'application/pdf' ? (
                  <iframe
                    src={scanAttachment.dataUrl}
                    title={`Prescription ${activeRx.id}`}
                    className="w-full h-96 bg-white"
                  />
                ) : (
                  <img
                    src={scanAttachment.dataUrl}
                    alt={`Uploaded prescription for ${activeRx.patientName}`}
                    className="w-full max-h-[420px] object-contain bg-white"
                  />
                )}
              </div>
            ) : (
              <div className="border-2 border-dashed border-light-outline-variant rounded-xl bg-light-surface-container-low p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between border-b border-light-outline-variant pb-3">
                  <div>
                    <p className="text-lg font-bold text-light-on-surface">{activeRx.prescriber}</p>
                    <p className="text-xs text-light-on-surface-variant">
                      Medical License #{activeRx.prescriberLicense} · Verified Registry
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-primary">Rx</span>
                </div>
                <div className="text-sm text-light-on-surface flex flex-col gap-1">
                  <p>
                    <span className="text-light-on-surface-variant">Patient:</span>{' '}
                    <strong>{activeRx.patientName}</strong>
                  </p>
                  <p>
                    <span className="text-light-on-surface-variant">Date Issued:</span> {activeRx.issuedDate}
                  </p>
                </div>
                <div className="bg-light-surface border border-light-outline-variant rounded-lg p-4 flex flex-col gap-2">
                  {activeRx.items.map((item) => (
                    <div key={item.productId} className="flex items-center justify-between text-sm">
                      <span className="font-medium">{item.name}</span>
                      <span className="font-mono text-xs text-light-on-surface-variant">
                        Dispense Qty: {item.qty}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-end justify-between pt-3 border-t border-light-outline-variant text-xs text-light-on-surface-variant">
                  <span>Digital record · Upload a scan locally or connect Cloud Storage</span>
                  <span className="italic font-semibold text-light-on-surface text-sm">
                    {activeRx.prescriber}
                  </span>
                </div>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setScanOpen(false)}
                className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold"
              >
                Close Preview
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
