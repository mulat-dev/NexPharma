import { useState, useEffect } from 'react';
import {
  Check,
  ShieldCheck,
  Printer,
  ArrowCounterClockwise as RotateCcw,
  SpinnerGap as Loader2,
  ClipboardText as ClipboardList,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import {
  fetchAllUsers,
  fetchRecentAuditLogs,
  roleDisplayLabel,
  updateUserRole,
} from '../services/firestoreService';
import type { AuditLogEntry, PharmacySettings, UserProfile, UserRole } from '../types';

type SettingsTab = 'general' | 'inventory' | 'prescriptions' | 'security' | 'hardware' | 'audit';

const ROLE_OPTIONS: UserRole[] = [
  'chief_pharmacist',
  'branch_pharmacist',
  'storekeeper',
  'cashier',
  'delivery_courier',
  'accountant',
  'customer',
];

const RBAC_ROLES = [
  { name: 'Chief Pharmacist', scope: 'Full clinical, inventory, POS, and RBAC administration' },
  { name: 'Branch Pharmacist', scope: 'Prescription review, dispensing authorization, batch quarantine' },
  { name: 'Storekeeper', scope: 'Goods receiving, branch transfers, supplier POs' },
  { name: 'Cashier', scope: 'POS sales, shift open/close, receipt printing' },
  { name: 'Delivery Courier', scope: 'Assigned route stops, COD collection, proof of delivery' },
  { name: 'Accountant', scope: 'Read-only financial reports, P&L, CSV/PDF exports' },
  { name: 'Customer', scope: 'Online store browsing, own orders and Rx uploads' },
];

export function SettingsView() {
  const { state, updateSettings, resetDemoData, pushToast, isAdmin, userProfile, signOut } = usePharmacy();
  const [tab, setTab] = useState<SettingsTab>('general');
  const [draft, setDraft] = useState<PharmacySettings>(state.settings);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    setDraft(state.settings);
  }, [state.settings]);

  useEffect(() => {
    if (!rolesOpen || !isAdmin) return;
    setLoadingUsers(true);
    fetchAllUsers()
      .then(setUsersList)
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Unable to load users.', 'error'))
      .finally(() => setLoadingUsers(false));
  }, [rolesOpen, isAdmin, pushToast]);

  useEffect(() => {
    if (tab !== 'audit' || !isAdmin) return;
    setLoadingAudit(true);
    fetchRecentAuditLogs()
      .then(setAuditLogs)
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Unable to load audit logs.', 'error'))
      .finally(() => setLoadingAudit(false));
  }, [tab, isAdmin, pushToast]);

  const handleRoleChange = async (target: UserProfile, nextRole: UserRole, nextActive: boolean) => {
    if (!userProfile) return;
    setSavingUid(target.uid);
    try {
      await updateUserRole(target.uid, nextRole, nextActive, userProfile);
      setUsersList((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, role: nextRole, active: nextActive } : u))
      );
      pushToast(`Updated ${target.displayName} to ${roleDisplayLabel(nextRole)}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Role update failed.', 'error');
    } finally {
      setSavingUid(null);
    }
  };

  const handleSave = () => {
    updateSettings(draft);
  };

  const handleDiscard = () => {
    setDraft(state.settings);
    pushToast('Discarded unsaved changes.', 'info');
  };

  const handleRevokeConfirm = async () => {
    setRevokeOpen(false);
    await signOut();
  };

  const showGeneral = tab === 'general';
  const showInventory = tab === 'general' || tab === 'inventory';
  const showRx = tab === 'general' || tab === 'prescriptions';
  const showSecurity = tab === 'general' || tab === 'security';
  const showHardware = tab === 'general' || tab === 'hardware';

  return (
    <div className="flex flex-col gap-6">
      {/* Page Title & Save Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Settings &amp; Configuration
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Branch licensing, FEFO inventory controls, prescription compliance, and staff security rules.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDiscard}
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-sm font-semibold"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark transition-colors text-sm font-semibold whitespace-nowrap"
          >
            <Check className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Save Changes</span>
          </button>
        </div>
      </div>

      {/* Settings Section Tabs */}
      <div
        role="tablist"
        aria-label="Settings Categories"
        className="flex flex-wrap items-center gap-2 border-b border-light-outline-variant pb-3"
      >
        {(
          [
            ['general', 'General & Branch'],
            ['inventory', 'Inventory & FEFO'],
            ['prescriptions', 'Prescriptions'],
            ['security', 'Roles & Security'],
            ['hardware', 'Payments & Hardware'],
            ['audit', 'Audit Trail'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-[42px] px-4 rounded-lg text-sm transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-primary-container text-on-primary-container font-semibold'
                : 'text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface font-medium'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 12-Column Settings Grid */}
      {tab === 'audit' ? (
        <section className="bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold text-light-on-surface flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-primary" aria-hidden="true" />
                <span>Compliance Audit Trail</span>
              </h2>
              <p className="text-[13px] text-light-on-surface-variant">
                Immutable append-only log of POS sales, inventory changes, prescription decisions, and role updates.
              </p>
            </div>
            <StatusBadge variant="success" label="Immutable" />
          </header>
          {!isAdmin ? (
            <p className="text-sm text-light-on-surface-variant py-6 text-center">
              Only the Chief Pharmacist can view the full compliance audit log.
            </p>
          ) : loadingAudit ? (
            <div className="flex items-center justify-center py-8 gap-2 text-sm text-light-on-surface-variant">
              <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
              <span>Loading audit events...</span>
            </div>
          ) : auditLogs.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant py-6 text-center">
              No audit log entries recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-light-outline-variant text-xs font-semibold text-light-on-surface-variant">
                    <th className="py-2.5 pr-4">Time</th>
                    <th className="py-2.5 pr-4">Actor</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Entity</th>
                    <th className="py-2.5">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-light-surface-container-low">
                      <td className="py-2.5 pr-4 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                        {log.createdAtLabel}
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        <span className="font-medium text-light-on-surface">{log.actorName}</span>
                        <span className="block text-[11px] text-light-on-surface-variant">{log.actorRole}</span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-primary whitespace-nowrap">{log.action}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                        {log.entityType}/{log.entityId}
                      </td>
                      <td className="py-2.5 text-light-on-surface">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols) */}
        <div className="xl:col-span-8 flex flex-col gap-6">
          {showGeneral ? (
            <section className="bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
              <header className="flex items-start justify-between gap-2 border-b border-light-outline-variant pb-4">
                <div className="flex flex-col gap-1">
                  <h2 className="text-xl font-semibold text-light-on-surface">Pharmacy &amp; Branch Profile</h2>
                  <p className="text-[13px] text-light-on-surface-variant">
                    Statutory details printed on receipts, invoices, and dispensing labels.
                  </p>
                </div>
                <StatusBadge variant="success" icon="check" label="Licensed" />
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pharmacy-name" className="text-[13px] font-medium text-light-on-surface">
                    Legal Pharmacy Name
                  </label>
                  <input
                    id="pharmacy-name"
                    type="text"
                    value={draft.pharmacyName}
                    onChange={(e) => setDraft({ ...draft, pharmacyName: e.target.value })}
                    className="min-h-[44px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="license-id" className="text-[13px] font-medium text-light-on-surface">
                    Pharmacy License Number
                  </label>
                  <input
                    id="license-id"
                    type="text"
                    value={draft.licenseId}
                    onChange={(e) => setDraft({ ...draft, licenseId: e.target.value })}
                    className="min-h-[44px] px-3 rounded-lg border border-light-outline-variant bg-light-surface font-mono text-xs text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="currency-select" className="text-[13px] font-medium text-light-on-surface">
                    Base Currency (Decimal Ledger)
                  </label>
                  <select
                    id="currency-select"
                    value={draft.currency}
                    onChange={(e) =>
                      setDraft({ ...draft, currency: e.target.value as PharmacySettings['currency'] })
                    }
                    className="min-h-[44px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    <option value="ETB">ETB (Br) — Ethiopian Birr</option>
                    <option value="USD">USD ($) — Minor Unit Cents</option>
                    <option value="EUR">EUR (€) — Minor Unit Cents</option>
                    <option value="GBP">GBP (£) — Minor Unit Pence</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="tax-rate" className="text-[13px] font-medium text-light-on-surface">
                    Default Sales Tax (%)
                  </label>
                  <input
                    id="tax-rate"
                    type="number"
                    step="0.1"
                    min={0}
                    max={30}
                    value={draft.taxRate}
                    onChange={(e) => setDraft({ ...draft, taxRate: Number(e.target.value) })}
                    className="min-h-[44px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm text-light-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </section>
          ) : null}

          {showInventory ? (
            <section className="bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
              <header className="flex flex-col gap-1 border-b border-light-outline-variant pb-4">
                <h2 className="text-xl font-semibold text-light-on-surface">Inventory &amp; FEFO Controls</h2>
                <p className="text-[13px] text-light-on-surface-variant">
                  Transaction-safe batch allocation and automated expiry guardrails.
                </p>
              </header>

              <div className="flex flex-col divide-y divide-light-outline-variant">
                <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-light-on-surface">
                      Enforce FEFO (First Expired, First Out)
                    </span>
                    <span className="text-[13px] text-light-on-surface-variant">
                      Automatically allocate the earliest-expiring eligible batch on POS and online orders.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.enforceFefo}
                    onChange={(e) => setDraft({ ...draft, enforceFefo: e.target.checked })}
                    className="w-5 h-5 rounded border-light-outline text-primary focus:ring-primary shrink-0"
                  />
                </label>

                <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-light-on-surface">
                      Block Expired, Recalled &amp; Quarantined Stock
                    </span>
                    <span className="text-[13px] text-light-on-surface-variant">
                      Exclude restricted batches from available stock calculations and block checkout.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.blockRestricted}
                    onChange={(e) => setDraft({ ...draft, blockRestricted: e.target.checked })}
                    className="w-5 h-5 rounded border-light-outline text-primary focus:ring-primary shrink-0"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="flex flex-col gap-1">
                  <label htmlFor="expiry-window" className="text-[13px] font-medium text-light-on-surface">
                    Expiry Alert Window (Days)
                  </label>
                  <input
                    id="expiry-window"
                    type="number"
                    min={15}
                    max={365}
                    value={draft.expiryWindowDays}
                    onChange={(e) => setDraft({ ...draft, expiryWindowDays: Number(e.target.value) })}
                    className="min-h-[44px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="reservation-ttl" className="text-[13px] font-medium text-light-on-surface">
                    Online Stock Reservation TTL (Min)
                  </label>
                  <input
                    id="reservation-ttl"
                    type="number"
                    min={5}
                    max={120}
                    value={draft.reservationTtlMin}
                    onChange={(e) => setDraft({ ...draft, reservationTtlMin: Number(e.target.value) })}
                    className="min-h-[44px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </section>
          ) : null}

          {showRx ? (
            <section className="bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
              <header className="flex flex-col gap-1 border-b border-light-outline-variant pb-4">
                <h2 className="text-xl font-semibold text-light-on-surface">
                  Prescription &amp; Privacy Compliance
                </h2>
                <p className="text-[13px] text-light-on-surface-variant">
                  Regulated dispensing checks and private encrypted document storage.
                </p>
              </header>

              <div className="flex flex-col divide-y divide-light-outline-variant">
                <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-light-on-surface">
                      Licensed Pharmacist Verification Required
                    </span>
                    <span className="text-[13px] text-light-on-surface-variant">
                      Block dispensing of Rx-only medicines until a licensed pharmacist approves.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.requirePharmacistVerification}
                    onChange={(e) =>
                      setDraft({ ...draft, requirePharmacistVerification: e.target.checked })
                    }
                    className="w-5 h-5 rounded border-light-outline text-primary focus:ring-primary shrink-0"
                  />
                </label>

                <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-light-on-surface">
                      Private Storage &amp; Signed Download Links
                    </span>
                    <span className="text-[13px] text-light-on-surface-variant">
                      Keep prescription scans isolated from public CDN storage with audit logging.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.privateSignedStorage}
                    onChange={(e) => setDraft({ ...draft, privateSignedStorage: e.target.checked })}
                    className="w-5 h-5 rounded border-light-outline text-primary focus:ring-primary shrink-0"
                  />
                </label>
              </div>
            </section>
          ) : null}
        </div>

        {/* Right Column (4 cols) */}
        <div className="xl:col-span-4 flex flex-col gap-6">
          {showSecurity ? (
            <section className="bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
              <header className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
                <h2 className="text-xl font-semibold text-light-on-surface">Security &amp; RBAC</h2>
                <ShieldCheck className="w-5 h-5 text-primary" aria-hidden="true" />
              </header>

              <div className="flex flex-col gap-3">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-[13px] font-medium text-light-on-surface">Enforce Staff MFA</span>
                  <input
                    type="checkbox"
                    checked={draft.enforceMfa}
                    onChange={(e) => setDraft({ ...draft, enforceMfa: e.target.checked })}
                    className="w-5 h-5 rounded border-light-outline text-primary focus:ring-primary"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-[13px] font-medium text-light-on-surface">Branch-Scoped Access</span>
                  <input
                    type="checkbox"
                    checked={draft.branchScopedAccess}
                    onChange={(e) => setDraft({ ...draft, branchScopedAccess: e.target.checked })}
                    className="w-5 h-5 rounded border-light-outline text-primary focus:ring-primary"
                  />
                </label>

                <div className="flex flex-col gap-1 pt-1">
                  <label htmlFor="session-timeout" className="text-[13px] font-medium text-light-on-surface">
                    Idle Session Timeout
                  </label>
                  <select
                    id="session-timeout"
                    value={draft.sessionTimeoutMin}
                    onChange={(e) => setDraft({ ...draft, sessionTimeoutMin: Number(e.target.value) })}
                    className="min-h-[44px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between">
                <span className="text-[13px] text-light-on-surface-variant">6 RBAC roles active</span>
                <button
                  type="button"
                  onClick={() => setRolesOpen(true)}
                  className="text-[13px] font-semibold text-primary hover:text-primary-dark"
                >
                  Manage Roles
                </button>
              </div>
            </section>
          ) : null}

          {showHardware ? (
            <section className="bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
              <header className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
                <h2 className="text-xl font-semibold text-light-on-surface">Hardware &amp; Gateways</h2>
                <Printer className="w-5 h-5 text-primary" aria-hidden="true" />
              </header>

              <ul className="flex flex-col divide-y divide-light-outline-variant">
                <li className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-[13px] font-medium text-light-on-surface">80mm Thermal Printer</span>
                    <span className="text-[13px] text-light-on-surface-variant">POS Counter #1 · USB</span>
                  </div>
                  <StatusBadge variant="success" label="Ready" />
                </li>
                <li className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-[13px] font-medium text-light-on-surface">Barcode Label Printer</span>
                    <span className="text-[13px] text-light-on-surface-variant">Storekeeper Desk</span>
                  </div>
                  <StatusBadge variant="success" label="Ready" />
                </li>
                <li className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-[13px] font-medium text-light-on-surface">Payment Webhooks</span>
                    <span className="text-[13px] text-light-on-surface-variant">Card &amp; Mobile Money</span>
                  </div>
                  <StatusBadge variant="info" label="Verified" />
                </li>
              </ul>
            </section>
          ) : null}

          {/* Emergency Controls */}
          <section className="bg-light-surface border border-error rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <header className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold text-error">Emergency Controls</h2>
              <p className="text-[13px] text-light-on-surface-variant">
                Immediately revoke active staff sessions across all branch terminals.
              </p>
            </header>
            <button
              type="button"
              onClick={() => setRevokeOpen(true)}
              className="w-full inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-error text-on-error hover:opacity-90 transition-opacity text-sm font-semibold"
            >
              Revoke All Staff Sessions
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              disabled={!isAdmin}
              className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-lg border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container disabled:opacity-50 text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Re-seed Cloud Database to Default
            </button>
          </section>
        </div>
      </div>
      )}

      {/* Manage RBAC Roles Modal */}
      <Modal
        open={rolesOpen}
        onClose={() => setRolesOpen(false)}
        title="Active RBAC Roles & Staff Directory"
        subtitle="Assign live Firestore roles to authenticated NexPharma accounts."
        maxWidth="max-w-2xl"
      >
        <div className="flex flex-col gap-5">
          {isAdmin ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-light-on-surface">Registered Accounts</h3>
              {loadingUsers ? (
                <div className="flex items-center gap-2 py-4 text-sm text-light-on-surface-variant">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
                  <span>Loading accounts...</span>
                </div>
              ) : (
                <ul className="divide-y divide-light-outline-variant border border-light-outline-variant rounded-xl px-3">
                  {usersList.map((u) => (
                    <li key={u.uid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold flex items-center justify-center shrink-0">
                          {u.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-light-on-surface truncate">{u.displayName}</p>
                          <p className="text-xs font-mono text-light-on-surface-variant truncate">{u.uid.slice(0, 16)}...</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Role for ${u.displayName}`}
                          value={u.role}
                          disabled={savingUid === u.uid}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole, u.active)}
                          className="min-h-[38px] px-2.5 rounded-lg border border-light-outline-variant bg-light-surface text-xs font-medium"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {roleDisplayLabel(r)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={savingUid === u.uid || u.uid === userProfile?.uid}
                          onClick={() => handleRoleChange(u, u.role, !u.active)}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border ${
                            u.active
                              ? 'border-light-outline-variant text-light-on-surface-variant hover:text-error'
                              : 'border-primary text-primary'
                          } disabled:opacity-40`}
                        >
                          {u.active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-light-on-surface">Role Permission Matrix</h3>
            <ul className="divide-y divide-light-outline-variant">
              {RBAC_ROLES.map((role) => (
                <li key={role.name} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-light-on-surface">{role.name}</p>
                    <p className="text-xs text-light-on-surface-variant">{role.scope}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Modal>

      {/* Confirm Revoke Sessions Modal */}
      <Modal
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        title="Revoke All Staff Sessions?"
        subtitle="All active POS counters and staff browsers will be required to sign in again."
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setRevokeOpen(false)}
            className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRevokeConfirm}
            className="min-h-[42px] px-5 rounded-lg bg-error text-on-error text-sm font-semibold hover:opacity-90"
          >
            Confirm Revoke
          </button>
        </div>
      </Modal>
    </div>
  );
}
