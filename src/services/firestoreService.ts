import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { INITIAL_STATE } from '../data/seedData';
import type {
  AuditLogEntry,
  Batch,
  BranchName,
  ControlledLedgerEntry,
  DeliveryStop,
  HeldSale,
  NotificationItem,
  Order,
  PatientProfile,
  PharmacySettings,
  Prescription,
  Product,
  PurchaseOrder,
  StockReturnRecord,
  Supplier,
  UserProfile,
  UserRole,
} from '../types';
import { BLUEPRINT_LIMITS, clampNum, clampStr, isValidIsoDate, sanitizeId } from '../utils/validation';
import { TODAY_ISO } from '../utils/format';

export const CONFIG_DOC_PATH = 'settings/pharmacy_config';

export function buildInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase().slice(0, BLUEPRINT_LIMITS.initialsMax);
}

export function isStaffRole(role: UserRole | null | undefined): boolean {
  return (
    role === 'chief_pharmacist' ||
    role === 'branch_pharmacist' ||
    role === 'storekeeper' ||
    role === 'cashier' ||
    role === 'delivery_courier' ||
    role === 'accountant'
  );
}

export function roleDisplayLabel(role: UserRole): string {
  const map: Record<UserRole, string> = {
    chief_pharmacist: 'Chief Pharmacist',
    branch_pharmacist: 'Branch Pharmacist',
    storekeeper: 'Storekeeper',
    cashier: 'Cashier',
    delivery_courier: 'Delivery Courier',
    accountant: 'Accountant',
    customer: 'Customer',
  };
  return map[role];
}

function formatTs(val: unknown): string {
  if (val instanceof Timestamp) {
    const d = val.toDate();
    return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
  }
  return typeof val === 'string' ? val : TODAY_ISO;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const uid = sanitizeId(user.uid);
  const email = (user.email ?? '').trim().toLowerCase();
  const isBootstrapAdmin = user.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const userRef = doc(db, 'users', uid);

  try {
    // If bootstrapped admin, ensure /admins/{uid} existence marker exists first.
    if (isBootstrapAdmin) {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          grantedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
    }

    const snap = await getDoc(userRef);
    const displayName = clampStr(user.displayName || email.split('@')[0] || 'Staff Member', BLUEPRINT_LIMITS.displayNameMax);
    const initials = buildInitials(displayName);

    let profile: UserProfile;
    if (!snap.exists()) {
      const role: UserRole = isBootstrapAdmin ? 'chief_pharmacist' : 'customer';
      await setDoc(userRef, {
        uid,
        displayName,
        role,
        assignedBranch: INITIAL_STATE.activeBranch,
        active: true,
        initials,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = {
        uid,
        displayName,
        role,
        assignedBranch: INITIAL_STATE.activeBranch,
        active: true,
        initials,
        email,
      };
    } else {
      const data = snap.data();
      profile = {
        uid,
        displayName: String(data.displayName ?? displayName),
        role: (data.role as UserRole) ?? 'customer',
        assignedBranch: (data.assignedBranch as BranchName) ?? INITIAL_STATE.activeBranch,
        active: Boolean(data.active ?? true),
        initials: String(data.initials ?? initials),
        email,
      };
    }

    // Store PII strictly in /users/{uid}/private/info
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email: clampStr(email || 'unknown@example.com', BLUEPRINT_LIMITS.emailMax),
        updatedAt: serverTimestamp(),
      });
    }

    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export function serializeConfig(
  settings: PharmacySettings,
  meta: { activeBranch: BranchName; shiftNumber: number; shiftOpen: boolean; shiftOpeningFloat: number; seeded: boolean }
) {
  return {
    pharmacyName: clampStr(settings.pharmacyName, BLUEPRINT_LIMITS.pharmacyNameMax) || 'NexPharma',
    licenseId: clampStr(settings.licenseId, BLUEPRINT_LIMITS.licenseIdMax) || 'PH-2026-0001',
    currency: settings.currency,
    taxRate: clampNum(settings.taxRate, 0, 30),
    enforceFefo: Boolean(settings.enforceFefo),
    blockRestricted: Boolean(settings.blockRestricted),
    expiryWindowDays: clampNum(Math.round(settings.expiryWindowDays), 15, 365),
    reservationTtlMin: clampNum(Math.round(settings.reservationTtlMin), 5, 120),
    requirePharmacistVerification: Boolean(settings.requirePharmacistVerification),
    privateSignedStorage: Boolean(settings.privateSignedStorage),
    enforceMfa: Boolean(settings.enforceMfa),
    branchScopedAccess: Boolean(settings.branchScopedAccess),
    sessionTimeoutMin: clampNum(Math.round(settings.sessionTimeoutMin), 5, 240),
    printerCounterName: clampStr(settings.printerCounterName, BLUEPRINT_LIMITS.printerNameMax),
    barcodePrinterName: clampStr(settings.barcodePrinterName, BLUEPRINT_LIMITS.printerNameMax),
    activeBranch: meta.activeBranch,
    shiftNumber: clampNum(Math.round(meta.shiftNumber), 0, 1000000),
    shiftOpen: Boolean(meta.shiftOpen),
    shiftOpeningFloat: clampNum(meta.shiftOpeningFloat, 0, 1000000),
    seeded: Boolean(meta.seeded),
    updatedAt: serverTimestamp(),
  };
}

export function serializeProduct(p: Omit<Product, 'id'>) {
  return {
    sku: clampStr(p.sku, BLUEPRINT_LIMITS.skuMax) || 'SKU-NEW',
    barcode: clampStr(p.barcode, BLUEPRINT_LIMITS.barcodeMax),
    name: clampStr(p.name, BLUEPRINT_LIMITS.productNameMax) || 'Unnamed Product',
    description: clampStr(p.description, BLUEPRINT_LIMITS.descriptionMax),
    category: p.category,
    rxRequired: Boolean(p.rxRequired),
    price: clampNum(Number(p.price), 0, 100000),
    costPrice: clampNum(Number(p.costPrice), 0, 100000),
    reorderThreshold: clampNum(Number(p.reorderThreshold), 0, 100000),
    unitLabel: clampStr(p.unitLabel, BLUEPRINT_LIMITS.unitLabelMax) || 'units',
    manufacturer: clampStr(p.manufacturer, BLUEPRINT_LIMITS.manufacturerMax),
    updatedAt: serverTimestamp(),
  };
}

export function serializeBatch(b: Omit<Batch, 'id'>) {
  const physical = clampNum(Math.round(b.physical), 0, 1000000);
  const reserved = clampNum(Math.round(b.reserved), 0, physical);
  return {
    batchNo: clampStr(b.batchNo, BLUEPRINT_LIMITS.batchNoMax) || 'BATCH-NEW',
    productId: sanitizeId(b.productId),
    medicine: clampStr(b.medicine, BLUEPRINT_LIMITS.productNameMax) || 'Medicine',
    supplier: clampStr(b.supplier, BLUEPRINT_LIMITS.supplierMax),
    branch: b.branch,
    expiryDate: isValidIsoDate(b.expiryDate) ? b.expiryDate : '2027-12-31',
    physical,
    reserved,
    unitLabel: clampStr(b.unitLabel, BLUEPRINT_LIMITS.unitLabelMax) || 'units',
    unitCost: clampNum(Number(b.unitCost), 0, 100000),
    quarantined: Boolean(b.quarantined),
    reorderThreshold: clampNum(Number(b.reorderThreshold), 0, 100000),
    receivedDate: isValidIsoDate(b.receivedDate) ? b.receivedDate : TODAY_ISO,
    updatedAt: serverTimestamp(),
  };
}

export function serializeOrder(o: Order, customerUid: string) {
  const base: Record<string, unknown> = {
    channel: o.channel,
    branch: o.branch,
    customerName: clampStr(o.customerName, BLUEPRINT_LIMITS.customerNameMax) || 'Walk-in Customer',
    customerUid: customerUid ? sanitizeId(customerUid) : '',
    items: o.items.slice(0, BLUEPRINT_LIMITS.maxOrderItems).map((item) => ({
      productId: sanitizeId(item.productId),
      name: clampStr(item.name, BLUEPRINT_LIMITS.productNameMax) || 'Item',
      batchNo: clampStr(item.batchNo, BLUEPRINT_LIMITS.batchNoMax) || 'FEFO',
      qty: clampNum(Math.round(item.qty), 1, 10000),
      unitPrice: clampNum(Number(item.unitPrice), 0, 100000),
    })),
    subtotal: clampNum(Number(o.subtotal), 0, 1000000),
    discount: clampNum(Number(o.discount), 0, 1000000),
    tax: clampNum(Number(o.tax), 0, 1000000),
    total: clampNum(Number(o.total), 0, 1000000),
    paymentMethod: o.paymentMethod,
    status: o.status,
    createdAtLabel: clampStr(o.createdAt, BLUEPRINT_LIMITS.createdAtLabelMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (o.rxId) {
    base.rxId = clampStr(o.rxId, BLUEPRINT_LIMITS.rxIdMax);
  }
  return base;
}

export function serializePrescription(rx: Prescription, patientUid: string) {
  const base: Record<string, unknown> = {
    patientUid: patientUid ? sanitizeId(patientUid) : '',
    patientName: clampStr(rx.patientName, BLUEPRINT_LIMITS.customerNameMax) || 'Patient',
    prescriber: clampStr(rx.prescriber, BLUEPRINT_LIMITS.prescriberMax) || 'Prescriber',
    prescriberLicense: clampStr(rx.prescriberLicense, BLUEPRINT_LIMITS.prescriberLicenseMax) || 'MD-00000',
    issuedDate: isValidIsoDate(rx.issuedDate) ? rx.issuedDate : TODAY_ISO,
    submittedAgo: clampStr(rx.submittedAgo, BLUEPRINT_LIMITS.submittedAgoMax),
    submittedTimestamp: clampNum(Math.round(rx.submittedTimestamp), 0, 1000000000),
    summary: clampStr(rx.summary, BLUEPRINT_LIMITS.summaryMax),
    scanFileName: clampStr(rx.scanFileName, BLUEPRINT_LIMITS.scanFileNameMax),
    status: rx.status,
    items: rx.items.slice(0, BLUEPRINT_LIMITS.maxRxItems).map((item) => ({
      productId: sanitizeId(item.productId),
      name: clampStr(item.name, BLUEPRINT_LIMITS.productNameMax) || 'Item',
      qty: clampNum(Math.round(item.qty), 1, 10000),
      batchNo: clampStr(item.batchNo, BLUEPRINT_LIMITS.batchNoMax),
      available: clampNum(Math.round(item.available), 0, 1000000),
      checked: Boolean(item.checked),
    })),
    notes: clampStr(rx.notes, BLUEPRINT_LIMITS.notesMax),
    isUrgent: Boolean(rx.isUrgent),
    source: rx.source,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (rx.orderId) {
    base.orderId = clampStr(rx.orderId, BLUEPRINT_LIMITS.rxIdMax);
  }
  return base;
}

export function serializeDelivery(d: DeliveryStop, customerUid: string, courierUid = '') {
  const base: Record<string, unknown> = {
    orderId: clampStr(d.orderId, BLUEPRINT_LIMITS.rxIdMax) || 'ORD-NEW',
    customerUid: customerUid ? sanitizeId(customerUid) : '',
    courierUid: courierUid ? sanitizeId(courierUid) : '',
    recipient: clampStr(d.recipient, BLUEPRINT_LIMITS.customerNameMax) || 'Recipient',
    phone: clampStr(d.phone, BLUEPRINT_LIMITS.phoneMax),
    address: clampStr(d.address, BLUEPRINT_LIMITS.addressMax) || 'Local Address',
    zone: clampStr(d.zone, BLUEPRINT_LIMITS.zoneMax),
    distanceKm: clampNum(Number(d.distanceKm), 0, 1000),
    eta: clampStr(d.eta, BLUEPRINT_LIMITS.etaMax),
    rxRequired: Boolean(d.rxRequired),
    paidOnline: Boolean(d.paidOnline),
    amount: clampNum(Number(d.amount), 0, 1000000),
    codDue: clampNum(Number(d.codDue), 0, 1000000),
    status: d.status,
    updatedAt: serverTimestamp(),
  };
  if (d.deliveredAt !== undefined) base.deliveredAt = clampStr(d.deliveredAt, BLUEPRINT_LIMITS.etaMax);
  if (d.proofRecipient !== undefined) base.proofRecipient = clampStr(d.proofRecipient, BLUEPRINT_LIMITS.customerNameMax);
  if (d.proofNote !== undefined) base.proofNote = clampStr(d.proofNote, BLUEPRINT_LIMITS.proofNoteMax);
  if (d.idVerified !== undefined) base.idVerified = Boolean(d.idVerified);
  return base;
}

export function serializeSupplier(s: Omit<Supplier, 'id'>) {
  return {
    name: clampStr(s.name, BLUEPRINT_LIMITS.supplierMax) || 'Supplier',
    contactName: clampStr(s.contactName, BLUEPRINT_LIMITS.customerNameMax),
    phone: clampStr(s.phone, BLUEPRINT_LIMITS.phoneMax),
    email: clampStr(s.email, BLUEPRINT_LIMITS.emailMax),
    balanceDue: clampNum(Number(s.balanceDue), 0, 10000000),
    leadTimeDays: clampNum(Math.round(s.leadTimeDays), 0, 365),
    activeOrders: clampNum(Math.round(s.activeOrders), 0, 10000),
    status: s.status,
    updatedAt: serverTimestamp(),
  };
}

export function serializePurchaseOrder(po: PurchaseOrder) {
  return {
    supplierId: sanitizeId(po.supplierId),
    supplierName: clampStr(po.supplierName, BLUEPRINT_LIMITS.supplierMax) || 'Supplier',
    productId: sanitizeId(po.productId),
    medicine: clampStr(po.medicine, BLUEPRINT_LIMITS.productNameMax) || 'Medicine',
    qty: clampNum(Math.round(po.qty), 1, 100000),
    unitCost: clampNum(Number(po.unitCost), 0, 100000),
    total: clampNum(Number(po.total), 0, 10000000),
    branch: po.branch,
    expectedDate: isValidIsoDate(po.expectedDate) ? po.expectedDate : TODAY_ISO,
    status: po.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function serializeHeldSale(sale: HeldSale, ownerUid: string) {
  const base: Record<string, unknown> = {
    ownerUid: sanitizeId(ownerUid),
    customerName: clampStr(sale.customerName, BLUEPRINT_LIMITS.customerNameMax) || 'Walk-in Customer',
    items: sale.items.slice(0, BLUEPRINT_LIMITS.maxHeldItems).map((i) => ({
      productId: sanitizeId(i.productId),
      qty: clampNum(Math.round(i.qty), 1, 10000),
    })),
    discount: clampNum(Number(sale.discount), 0, 1000000),
    paymentMethod: sale.paymentMethod,
    heldAt: clampStr(sale.heldAt, BLUEPRINT_LIMITS.etaMax),
    createdAt: serverTimestamp(),
  };
  if (sale.rxId) base.rxId = clampStr(sale.rxId, BLUEPRINT_LIMITS.rxIdMax);
  return base;
}

export function serializeNotification(n: NotificationItem) {
  return {
    title: clampStr(n.title, BLUEPRINT_LIMITS.notificationTitleMax) || 'Alert',
    detail: clampStr(n.detail, BLUEPRINT_LIMITS.notificationDetailMax),
    time: clampStr(n.time, BLUEPRINT_LIMITS.notificationTimeMax) || 'Just now',
    type: n.type,
    route: n.route,
    read: Boolean(n.read),
    createdAt: serverTimestamp(),
  };
}

export function serializePatient(p: Omit<PatientProfile, 'id'>) {
  return {
    ownerUid: p.ownerUid ? sanitizeId(p.ownerUid) : '',
    fullName: clampStr(p.fullName, BLUEPRINT_LIMITS.customerNameMax) || 'Patient',
    phone: clampStr(p.phone, BLUEPRINT_LIMITS.phoneMax),
    dob: isValidIsoDate(p.dob) ? p.dob : '1990-01-01',
    allergies: p.allergies
      .map((a) => clampStr(a, BLUEPRINT_LIMITS.allergyMax))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.maxAllergies),
    chronicConditions: p.chronicConditions
      .map((c) => clampStr(c, BLUEPRINT_LIMITS.allergyMax))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.maxAllergies),
    insuranceProvider: clampStr(p.insuranceProvider, BLUEPRINT_LIMITS.insuranceMax),
    loyaltyPoints: clampNum(Math.round(p.loyaltyPoints), 0, 1000000),
    nextRefillDate: p.nextRefillDate && isValidIsoDate(p.nextRefillDate) ? p.nextRefillDate : '',
    refillMedication: clampStr(p.refillMedication, BLUEPRINT_LIMITS.productNameMax),
    notes: clampStr(p.notes, BLUEPRINT_LIMITS.notesMax),
    updatedAt: serverTimestamp(),
  };
}

export function serializeStockReturn(r: Omit<StockReturnRecord, 'id' | 'createdAtLabel'>, actorUid: string) {
  return {
    type: r.type,
    batchId: r.batchId ? sanitizeId(r.batchId) : '',
    batchNo: clampStr(r.batchNo, BLUEPRINT_LIMITS.batchNoMax),
    orderId: clampStr(r.orderId, BLUEPRINT_LIMITS.rxIdMax),
    productId: sanitizeId(r.productId),
    medicine: clampStr(r.medicine, BLUEPRINT_LIMITS.productNameMax) || 'Medicine',
    qty: clampNum(Math.round(r.qty), 1, 100000),
    amount: clampNum(Number(r.amount), 0, 1000000),
    reason: clampStr(r.reason, BLUEPRINT_LIMITS.reasonMax) || 'Operational adjustment',
    status: r.status,
    branch: r.branch,
    actorUid: sanitizeId(actorUid),
    actorName: clampStr(r.actorName, BLUEPRINT_LIMITS.displayNameMax) || 'Staff',
    createdAt: serverTimestamp(),
  };
}

export function serializeControlledEntry(entry: Omit<ControlledLedgerEntry, 'id' | 'createdAtLabel'>, actorUid: string) {
  return {
    productId: sanitizeId(entry.productId),
    medicine: clampStr(entry.medicine, BLUEPRINT_LIMITS.productNameMax) || 'Controlled item',
    batchNo: clampStr(entry.batchNo, BLUEPRINT_LIMITS.batchNoMax),
    qtyDispensed: clampNum(Math.round(entry.qtyDispensed), 1, 10000),
    patientName: clampStr(entry.patientName, BLUEPRINT_LIMITS.customerNameMax) || 'Patient',
    rxId: clampStr(entry.rxId, BLUEPRINT_LIMITS.rxIdMax),
    pharmacistName: clampStr(entry.pharmacistName, BLUEPRINT_LIMITS.displayNameMax) || 'Pharmacist',
    witnessName: clampStr(entry.witnessName, BLUEPRINT_LIMITS.displayNameMax) || 'Witness',
    branch: entry.branch,
    notes: clampStr(entry.notes, BLUEPRINT_LIMITS.descriptionMax),
    actorUid: sanitizeId(actorUid),
    createdAt: serverTimestamp(),
  };
}

export function checkPatientSafetyAlerts(
  patient: PatientProfile | undefined,
  medicationNames: string[]
): string[] {
  if (!patient || patient.allergies.length === 0) return [];
  const alerts: string[] = [];
  const crossReactions: Record<string, string[]> = {
    penicillin: ['amoxicillin', 'ampicillin'],
    aspirin: ['ibuprofen', 'naproxen', 'aspirin'],
    nsaid: ['ibuprofen', 'aspirin'],
  };
  for (const allergyRaw of patient.allergies) {
    const allergy = allergyRaw.toLowerCase();
    const targets = [allergy, ...(crossReactions[allergy] ?? [])];
    for (const med of medicationNames) {
      const medLower = med.toLowerCase();
      if (targets.some((t) => t && medLower.includes(t))) {
        alerts.push(`Allergy conflict: patient lists "${allergyRaw}" — conflicts with ${med}.`);
      }
    }
  }
  return Array.from(new Set(alerts));
}

export async function logAuditEvent(
  actor: UserProfile,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  branch: BranchName
) {
  const id = sanitizeId(`aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorUid: sanitizeId(actor.uid),
      actorName: clampStr(actor.displayName, BLUEPRINT_LIMITS.displayNameMax) || 'Staff',
      actorRole: clampStr(actor.role, 40),
      action: clampStr(action, BLUEPRINT_LIMITS.auditActionMax),
      entityType: clampStr(entityType, BLUEPRINT_LIMITS.auditEntityTypeMax),
      entityId: clampStr(entityId, BLUEPRINT_LIMITS.idMax),
      summary: clampStr(summary, BLUEPRINT_LIMITS.auditSummaryMax),
      branch: clampStr(branch, 80),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Surface structured error context
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function seedInitialPharmacyData(actor: UserProfile, force = false): Promise<boolean> {
  const cfgRef = doc(db, 'settings', 'pharmacy_config');
  try {
    const existingCfg = await getDoc(cfgRef);
    if (existingCfg.exists() && existingCfg.data()?.seeded === true && !force) {
      return false;
    }

    // Check which documents already exist so re-seeding never violates immutable
    // ledger rules (controlledLedger) or createdAt/affectedKeys update guards.
    const existingCollections = await Promise.all([
      getDocs(query(collection(db, 'batches'), limit(200))),
      getDocs(query(collection(db, 'purchaseOrders'), limit(200))),
      getDocs(query(collection(db, 'orders'), limit(200))),
      getDocs(query(collection(db, 'prescriptions'), limit(200))),
      getDocs(query(collection(db, 'deliveries'), limit(200))),
      getDocs(query(collection(db, 'notifications'), limit(200))),
      getDocs(query(collection(db, 'patients'), limit(200))),
      getDocs(query(collection(db, 'stockReturns'), limit(200))),
      getDocs(query(collection(db, 'controlledLedger'), limit(200))),
    ]);

    const [
      existingBatchesSnap,
      existingPoSnap,
      existingOrdersSnap,
      existingRxSnap,
      existingDelSnap,
      existingNotifSnap,
      existingPatientsSnap,
      existingReturnsSnap,
      existingControlledSnap,
    ] = existingCollections;

    const existingBatchProductMap = new Map<string, string>(
      existingBatchesSnap.docs.map((d) => [d.id, String(d.data()?.productId ?? '')])
    );
    const idSet = (snap: typeof existingPoSnap) => new Set(snap.docs.map((d) => d.id));
    const existingPoIds = idSet(existingPoSnap);
    const existingOrderIds = idSet(existingOrdersSnap);
    const existingRxIds = idSet(existingRxSnap);
    const existingDelIds = idSet(existingDelSnap);
    const existingNotifIds = idSet(existingNotifSnap);
    const existingPatientIds = idSet(existingPatientsSnap);
    const existingReturnIds = idSet(existingReturnsSnap);
    const existingControlledIds = idSet(existingControlledSnap);

    const batch = writeBatch(db);
    batch.set(
      cfgRef,
      serializeConfig(INITIAL_STATE.settings, {
        activeBranch: INITIAL_STATE.activeBranch,
        shiftNumber: INITIAL_STATE.shiftNumber,
        shiftOpen: INITIAL_STATE.shiftOpen,
        shiftOpeningFloat: INITIAL_STATE.shiftOpeningFloat,
        seeded: true,
      })
    );

    for (const p of INITIAL_STATE.products) {
      batch.set(doc(db, 'products', sanitizeId(p.id)), serializeProduct(p));
    }
    for (const b of INITIAL_STATE.batches) {
      const id = sanitizeId(b.id);
      const prevProductId = existingBatchProductMap.get(id);
      // Only overwrite an existing batch if productId is unchanged (enforced by rules)
      if (!prevProductId || prevProductId === sanitizeId(b.productId)) {
        batch.set(doc(db, 'batches', id), serializeBatch(b));
      }
    }
    for (const s of INITIAL_STATE.suppliers) {
      batch.set(doc(db, 'suppliers', sanitizeId(s.id)), serializeSupplier(s));
    }
    for (const po of INITIAL_STATE.purchaseOrders) {
      const id = sanitizeId(po.id);
      if (!existingPoIds.has(id)) {
        batch.set(doc(db, 'purchaseOrders', id), serializePurchaseOrder(po));
      }
    }
    for (const o of INITIAL_STATE.orders) {
      const id = sanitizeId(o.id);
      if (!existingOrderIds.has(id)) {
        batch.set(doc(db, 'orders', id), serializeOrder(o, actor.uid));
      }
    }
    for (const rx of INITIAL_STATE.prescriptions) {
      const id = sanitizeId(rx.id);
      if (!existingRxIds.has(id)) {
        batch.set(doc(db, 'prescriptions', id), serializePrescription(rx, actor.uid));
      }
    }
    for (const d of INITIAL_STATE.deliveries) {
      const id = sanitizeId(d.id);
      if (!existingDelIds.has(id)) {
        batch.set(doc(db, 'deliveries', id), serializeDelivery(d, actor.uid));
      }
    }
    for (const n of INITIAL_STATE.notifications) {
      const id = sanitizeId(n.id);
      if (!existingNotifIds.has(id)) {
        batch.set(doc(db, 'notifications', id), serializeNotification(n));
      }
    }
    for (const pat of INITIAL_STATE.patients) {
      const id = sanitizeId(pat.id);
      if (!existingPatientIds.has(id)) {
        batch.set(doc(db, 'patients', id), serializePatient(pat));
      }
    }
    for (const ret of INITIAL_STATE.stockReturns) {
      const id = sanitizeId(ret.id);
      if (!existingReturnIds.has(id)) {
        batch.set(doc(db, 'stockReturns', id), serializeStockReturn(ret, actor.uid));
      }
    }
    for (const ctl of INITIAL_STATE.controlledLedger) {
      const id = sanitizeId(ctl.id);
      if (!existingControlledIds.has(id)) {
        batch.set(doc(db, 'controlledLedger', id), serializeControlledEntry(ctl, actor.uid));
      }
    }

    batch.set(doc(db, 'auditLogs', sanitizeId(`aud-seed-${Date.now()}`)), {
      actorUid: sanitizeId(actor.uid),
      actorName: clampStr(actor.displayName, BLUEPRINT_LIMITS.displayNameMax) || 'Admin',
      actorRole: actor.role,
      action: force ? 'RESET_SEED_DATA' : 'INITIAL_SEED',
      entityType: 'system',
      entityId: 'pharmacy_config',
      summary: force
        ? 'Refreshed NexPharma config/catalog and inserted any missing starter records.'
        : 'Initialized NexPharma catalog, batches, orders, Rx queue, deliveries, and suppliers.',
      branch: INITIAL_STATE.activeBranch,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: String(data.displayName ?? 'User'),
        role: (data.role as UserRole) ?? 'customer',
        assignedBranch: (data.assignedBranch as BranchName) ?? INITIAL_STATE.activeBranch,
        active: Boolean(data.active ?? true),
        initials: String(data.initials ?? 'U'),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchRecentAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), limit(40)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actorUid: String(data.actorUid ?? ''),
          actorName: String(data.actorName ?? ''),
          actorRole: String(data.actorRole ?? ''),
          action: String(data.action ?? ''),
          entityType: String(data.entityType ?? ''),
          entityId: String(data.entityId ?? ''),
          summary: String(data.summary ?? ''),
          branch: String(data.branch ?? ''),
          createdAtLabel: formatTs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtLabel.localeCompare(a.createdAtLabel));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function updateUserRole(
  targetUid: string,
  role: UserRole,
  active: boolean,
  actor: UserProfile
): Promise<void> {
  const uid = sanitizeId(targetUid);
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      active,
      updatedAt: serverTimestamp(),
    });
    if (role === 'chief_pharmacist' && active) {
      await setDoc(doc(db, 'admins', uid), {
        grantedBy: sanitizeId(actor.uid),
        createdAt: serverTimestamp(),
      });
    }
    await logAuditEvent(
      actor,
      'UPDATE_USER_ROLE',
      'user',
      uid,
      `Set role to ${roleDisplayLabel(role)} (${active ? 'Active' : 'Disabled'})`,
      actor.assignedBranch
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchCustomerOrders(uid: string): Promise<Order[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'orders'), where('customerUid', '==', uid), limit(50))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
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
        createdAt: String(data.createdAtLabel ?? formatTs(data.createdAt)),
        rxId: data.rxId,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}
