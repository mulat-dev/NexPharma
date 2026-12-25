import React, { useMemo, useState } from 'react';
import {
  Plus,
  Warning as AlertTriangle,
  CalendarCheck as CalendarClock,
  UserCircle as UserRound,
  PencilSimple as Edit2,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import type { PatientProfile } from '../types';
import { daysUntil } from '../utils/format';

export function PatientsView() {
  const { state, savePatientProfile, globalSearch } = usePharmacy();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PatientProfile | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('1985-06-15');
  const [allergiesText, setAllergiesText] = useState('');
  const [conditionsText, setConditionsText] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [nextRefillDate, setNextRefillDate] = useState('');
  const [refillMedication, setRefillMedication] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return state.patients;
    return state.patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.allergies.some((a) => a.toLowerCase().includes(q)) ||
        p.refillMedication.toLowerCase().includes(q)
    );
  }, [state.patients, globalSearch]);

  const dueSoonCount = state.patients.filter(
    (p) => p.nextRefillDate && daysUntil(p.nextRefillDate) <= 30
  ).length;
  const allergyFlaggedCount = state.patients.filter((p) => p.allergies.length > 0).length;

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setPhone('');
    setDob('1985-06-15');
    setAllergiesText('');
    setConditionsText('');
    setInsuranceProvider('');
    setNextRefillDate('');
    setRefillMedication('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (p: PatientProfile) => {
    setEditing(p);
    setFullName(p.fullName);
    setPhone(p.phone);
    setDob(p.dob);
    setAllergiesText(p.allergies.join(', '));
    setConditionsText(p.chronicConditions.join(', '));
    setInsuranceProvider(p.insuranceProvider);
    setNextRefillDate(p.nextRefillDate);
    setRefillMedication(p.refillMedication);
    setNotes(p.notes);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    savePatientProfile({
      id: editing?.id,
      ownerUid: editing?.ownerUid ?? '',
      fullName: fullName.trim(),
      phone: phone.trim(),
      dob,
      allergies: allergiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      chronicConditions: conditionsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      insuranceProvider: insuranceProvider.trim(),
      loyaltyPoints: editing?.loyaltyPoints ?? 0,
      nextRefillDate,
      refillMedication: refillMedication.trim(),
      notes: notes.trim(),
    });
    setModalOpen(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Patients &amp; Refill Management
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Clinical profiles, drug allergy screening, chronic condition tracking, and upcoming refill schedules.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Add Patient</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Active Patients</p>
            <p className="text-2xl font-bold text-light-on-surface tabular-nums mt-1">{state.patients.length}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center">
            <UserRound className="w-5 h-5" aria-hidden="true" />
          </span>
        </article>
        <article className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Allergy Flagged</p>
            <p className="text-2xl font-bold text-warning tabular-nums mt-1">{allergyFlaggedCount}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-warning-container text-on-warning-container flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </span>
        </article>
        <article className="bg-light-surface border border-light-outline-variant rounded-2xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Refills Due (30d)</p>
            <p className="text-2xl font-bold text-info tabular-nums mt-1">{dueSoonCount}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-info-container text-on-info-container flex items-center justify-center">
            <CalendarClock className="w-5 h-5" aria-hidden="true" />
          </span>
        </article>
      </div>

      {/* Patient Directory Table */}
      <section className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Patient</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Allergies</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Insurance</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Next Refill</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Loyalty Pts</th>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-light-on-surface-variant">
                    No patient profiles found.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const refillDays = p.nextRefillDate ? daysUntil(p.nextRefillDate) : null;
                  return (
                    <tr key={p.id} className="hover:bg-light-surface-container-low">
                      <td className="px-4 py-3">
                        <p className="text-sm font-semibold text-light-on-surface">{p.fullName}</p>
                        <p className="text-xs text-light-on-surface-variant tabular-nums">
                          {p.phone || 'No phone'} · DOB {p.dob}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        {p.allergies.length > 0 ? (
                          <StatusBadge variant="warning" icon="warning" label={p.allergies.join(', ')} />
                        ) : (
                          <span className="text-xs text-light-on-surface-variant">None recorded</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-light-on-surface-variant">
                        {p.insuranceProvider || 'Self-pay'}
                      </td>
                      <td className="px-3 py-3">
                        {p.nextRefillDate ? (
                          <div>
                            <p className="text-xs font-medium text-light-on-surface">{p.refillMedication || 'Scheduled Rx'}</p>
                            <p className={`text-[11px] tabular-nums ${refillDays !== null && refillDays <= 14 ? 'text-warning font-semibold' : 'text-light-on-surface-variant'}`}>
                              {p.nextRefillDate} {refillDays !== null ? `(${refillDays}d)` : ''}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-light-on-surface-variant">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-sm font-semibold tabular-nums text-right text-primary">
                        {p.loyaltyPoints}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant hover:bg-light-surface-container text-xs font-semibold"
                        >
                          <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.fullName}` : 'Add Patient Profile'}
        subtitle="Allergy records automatically trigger warnings during prescription review."
      >
        <form onSubmit={handleSave} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Date of Birth</label>
              <input
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Insurance Provider &amp; ID</label>
              <input
                type="text"
                value={insuranceProvider}
                onChange={(e) => setInsuranceProvider(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Allergies (comma-separated)</label>
            <input
              type="text"
              placeholder="e.g., Penicillin, Aspirin, Sulfa drugs"
              value={allergiesText}
              onChange={(e) => setAllergiesText(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Chronic Conditions (comma-separated)</label>
            <input
              type="text"
              placeholder="e.g., Type 2 Diabetes, Hypertension"
              value={conditionsText}
              onChange={(e) => setConditionsText(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Refill Medication</label>
              <input
                type="text"
                value={refillMedication}
                onChange={(e) => setRefillMedication(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Next Refill Date</label>
              <input
                type="date"
                value={nextRefillDate}
                onChange={(e) => setNextRefillDate(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Clinical Notes</label>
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
              Save Profile
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
