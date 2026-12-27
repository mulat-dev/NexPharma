import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  Batch,
  BranchName,
  CartItem,
  ControlledLedgerEntry,
  DeliveryStop,
  HeldSale,
  NotificationItem,
  Order,
  PatientProfile,
  PaymentMethod,
  PharmacySettings,
  PharmacyState,
  Prescription,
  Product,
  PurchaseOrder,
  RouteId,
  RxStatus,
  StockReturnRecord,
  StockReturnStatus,
  Supplier,
  UserProfile,
} from '../types';
import { INITIAL_STATE } from '../data/seedData';
import { getBatchAvailable, getBatchStatus, getNowTimestamp, getTodayIso, TODAY_ISO } from '../utils/format';
import { recordShiftStart } from '../components/LiveClock';
import {
  auth,
  db,
  FIREBASE_CONSOLE_DATA_URL,
  handleFirestoreError,
  isQuotaError,
  OperationType,
  signOutUser,
  testConnection,
} from '../firebase';
import {
  ensureUserProfile,
  isStaffRole,
  logAuditEvent,
  seedInitialPharmacyData,
  serializeBatch,
  serializeConfig,
  serializeControlledEntry,
  serializeDelivery,
  serializeHeldSale,
  serializeNotification,
  serializeOrder,
  serializePatient,
  serializePrescription,
  serializeProduct,
  serializePurchaseOrder,
  serializeStockReturn,
} from '../services/firestoreService';
import { sanitizeId } from '../utils/validation';

export type PortalMode = 'admin' | 'pos' | 'store' | 'delivery';

function routeToHash(route: RouteId): string {
  if (route === 'online-store') return '#/store';
  if (route === 'pos') return '#/pos';
  if (route === 'delivery') return '#/delivery';
  return `#/admin/${route}`;
}

function hashToRoute(hash: string): RouteId | null {
  const clean = hash.replace(/^#\/?/, '').toLowerCase();
  if (!clean) return null;
  if (clean === 'store' || clean === 'online-store') return 'online-store';
  if (clean === 'pos') return 'pos';
  if (clean === 'delivery') return 'delivery';
  const adminMatch = clean.startsWith('admin/') ? clean.slice(6) : clean;
  const validAdminRoutes: RouteId[] = [
    'dashboard',
    'products',
    'inventory',
    'purchases',
    'prescriptions',
    'patients',
    'returns',
    'compliance',
    'accounting',
    'settings',
  ];
  return validAdminRoutes.includes(adminMatch as RouteId) ? (adminMatch as RouteId) : null;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

interface PharmacyContextValue {
  state: PharmacyState;
  activeRoute: RouteId;
  portalMode: PortalMode;
  setActiveRoute: (route: RouteId) => void;
  switchPortal: (portal: PortalMode) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  posPreload: { customerName: string; rxId?: string; items: CartItem[] } | null;
  clearPosPreload: () => void;
  toasts: ToastMessage[];
  pushToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  // Auth & backend sync state
  authReady: boolean;
  authUser: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  isStaff: boolean;
  isDbOffline: boolean;
  isSeeded: boolean;
  isDbLoading: boolean;
  isSeeding: boolean;
  signOut: () => Promise<void>;
  initializeSeedData: (force?: boolean) => Promise<void>;
  // Derived helpers
  pendingRxCount: number;
  batchAlertCount: number;
  unreadNotificationCount: number;
  getProductStock: (productId: string, branch?: BranchName) => { total: number; earliestBatch: Batch | null };
  // Actions
  setActiveBranch: (branch: BranchName) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  receiveGoods: (payload: {
    productId: string;
    batchNo: string;
    supplier: string;
    expiryDate: string;
    qty: number;
    unitCost: number;
    branch: BranchName;
  }) => void;
  transferBranchStock: (payload: {
    batchId: string;
    targetBranch: BranchName;
    qty: number;
  }) => boolean;
  toggleQuarantineBatch: (batchId: string) => void;
  adjustBatchQuantity: (batchId: string, delta: number) => void;
  completePosSale: (payload: {
    customerName: string;
    rxId?: string;
    items: CartItem[];
    discount: number;
    paymentMethod: PaymentMethod;
  }) => Order | null;
  holdPosSale: (sale: Omit<HeldSale, 'id' | 'heldAt'>) => void;
  removeHeldSale: (id: string) => void;
  toggleShift: (closingCount?: number) => void;
  updateRxStatus: (id: string, status: RxStatus, notes: string) => void;
  toggleRxItemChecked: (rxId: string, productId: string) => void;
  loadRxIntoPos: (rx: Prescription) => void;
  submitOnlineRx: (payload: {
    patientName: string;
    prescriber: string;
    prescriberLicense: string;
    productId: string;
    qty: number;
    fileName: string;
    notes: string;
  }) => Prescription;
  placeOnlineOrder: (payload: {
    customerName: string;
    phone: string;
    address: string;
    items: CartItem[];
    paymentMethod: PaymentMethod;
  }) => Order;
  recordProofOfDelivery: (payload: {
    deliveryId: string;
    recipientName: string;
    idVerified: boolean;
    codCollected: boolean;
    note: string;
  }) => void;
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (product: Product) => void;
  createPurchaseOrder: (payload: {
    supplierId: string;
    productId: string;
    qty: number;
    expectedDate: string;
  }) => void;
  receivePurchaseOrder: (poId: string) => void;
  updateSettings: (settings: PharmacySettings) => void;
  savePatientProfile: (patient: Omit<PatientProfile, 'id'> & { id?: string }) => void;
  recordStockReturn: (entry: Omit<StockReturnRecord, 'id' | 'createdAtLabel' | 'actorName' | 'branch'>) => void;
  updateStockReturnStatus: (id: string, status: StockReturnStatus) => void;
  addControlledLedgerEntry: (entry: Omit<ControlledLedgerEntry, 'id' | 'createdAtLabel' | 'branch'>) => void;
  resetDemoData: () => void;
}

const EMPTY_STATE: PharmacyState = {
  ...INITIAL_STATE,
  products: [],
  batches: [],
  orders: [],
  prescriptions: [],
  deliveries: [],
  suppliers: [],
  purchaseOrders: [],
  heldSales: [],
  notifications: [],
  patients: [],
  stockReturns: [],
  controlledLedger: [],
};

const PharmacyContext = createContext<PharmacyContextValue | null>(null);

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  return typeof val === 'string' ? val : new Date().toISOString();
}

const LOCAL_STATE_KEY = 'nexpharma_local_state_v1';

const LOCAL_ADMIN_PROFILE: UserProfile = {
  uid: 'local-admin',
  displayName: 'Mulat Tesfaye',
  role: 'chief_pharmacist',
  assignedBranch: 'Main Branch — Downtown',
  active: true,
  initials: 'MT',
  email: 'mullertesfaye101@gmail.com',
};

function loadLocalState(): PharmacyState {
  try {
    const raw = window.localStorage.getItem(LOCAL_STATE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<PharmacyState>;
    return {
      ...INITIAL_STATE,
      ...parsed,
      settings: {
        ...INITIAL_STATE.settings,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function PharmacyProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PharmacyState>(() => loadLocalState());
  const [activeRoute, setActiveRouteState] = useState<RouteId>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [posPreload, setPosPreload] = useState<{ customerName: string; rxId?: string; items: CartItem[] } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isDbOffline, setIsDbOffline] = useState(false);
  const [isSeeded, setIsSeeded] = useState(false);
  const [isDbLoading, setIsDbLoading] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const initRouteDoneRef = useRef(false);

  const isAdmin = userProfile?.role === 'chief_pharmacist';
  const isStaff = isStaffRole(userProfile?.role);

  const pushToast = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const reportWriteError = useCallback(
    (err: unknown, operation: OperationType, path: string) => {
      if (isQuotaError(err)) {
        pushToast(
          `Daily Firestore quota exceeded (resets midnight Pacific). View usage at ${FIREBASE_CONSOLE_DATA_URL}`,
          'error'
        );
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      pushToast(`Save failed: ${message.slice(0, 120)}`, 'error');
      console.error(`Firestore ${operation} error on ${path}:`, err);
    },
    [pushToast]
  );

  // Startup connection check (only once)
  useEffect(() => {
    testConnection().then((status) => {
      if (status === 'offline') setIsDbOffline(true);
    });
  }, []);

  // Auth readiness gate (opens directly with local persistent data when not signed in)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setUserProfile(LOCAL_ADMIN_PROFILE);
        setState(loadLocalState());
        setIsSeeded(true);
        setIsDbLoading(false);
        setAuthReady(true);
        return;
      }
      setIsDbLoading(true);
      try {
        const profile = await ensureUserProfile(user);
        setUserProfile(profile);
        if (!initRouteDoneRef.current) {
          initRouteDoneRef.current = true;
          if (!isStaffRole(profile.role)) {
            setActiveRouteState('online-store');
          } else if (profile.role === 'delivery_courier') {
            setActiveRouteState('delivery');
          } else if (profile.role === 'cashier') {
            setActiveRouteState('pos');
          } else if (profile.role === 'accountant') {
            setActiveRouteState('accounting');
          } else {
            setActiveRouteState('dashboard');
          }
        }
      } catch (err) {
        reportWriteError(err, OperationType.WRITE, `users/${user.uid}`);
      } finally {
        setAuthReady(true);
        setIsDbLoading(false);
      }
    });
    return unsubscribe;
  }, [reportWriteError]);

  // Persist local state to localStorage when operating without Firebase Auth
  useEffect(() => {
    if (!authReady || authUser) return;
    try {
      window.localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [authReady, authUser, state]);

  // Real-time Firestore subscriptions (only when authenticated with Firebase)
  const uid = userProfile?.uid ?? '';
  const role = userProfile?.role ?? '';

  useEffect(() => {
    if (!authReady || !authUser || !uid || !role) return;
    const unsubs: Array<() => void> = [];
    const staffAccess = isStaffRole(role as UserProfile['role']);
    setIsDbLoading(true);

    // 1. Settings / shift config (single doc)
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'pharmacy_config'),
        (snap) => {
          setIsDbLoading(false);
          if (!snap.exists()) {
            setIsSeeded(false);
            return;
          }
          const d = snap.data();
          setIsSeeded(Boolean(d.seeded));
          setState((prev) => ({
            ...prev,
            activeBranch: (d.activeBranch as BranchName) ?? prev.activeBranch,
            shiftNumber: Number(d.shiftNumber ?? prev.shiftNumber),
            shiftOpen: Boolean(d.shiftOpen ?? prev.shiftOpen),
            shiftOpeningFloat: Number(d.shiftOpeningFloat ?? prev.shiftOpeningFloat),
            lastSavedAt: tsToIso(d.updatedAt),
            settings: {
              pharmacyName: String(d.pharmacyName ?? INITIAL_STATE.settings.pharmacyName),
              licenseId: String(d.licenseId ?? INITIAL_STATE.settings.licenseId),
              currency: (d.currency as PharmacySettings['currency']) ?? 'ETB',
              taxRate: Number(d.taxRate ?? 8.5),
              enforceFefo: Boolean(d.enforceFefo ?? true),
              blockRestricted: Boolean(d.blockRestricted ?? true),
              expiryWindowDays: Number(d.expiryWindowDays ?? 60),
              reservationTtlMin: Number(d.reservationTtlMin ?? 15),
              requirePharmacistVerification: Boolean(d.requirePharmacistVerification ?? true),
              privateSignedStorage: Boolean(d.privateSignedStorage ?? true),
              enforceMfa: Boolean(d.enforceMfa ?? true),
              branchScopedAccess: Boolean(d.branchScopedAccess ?? true),
              sessionTimeoutMin: Number(d.sessionTimeoutMin ?? 30),
              printerCounterName: String(d.printerCounterName ?? ''),
              barcodePrinterName: String(d.barcodePrinterName ?? ''),
            },
          }));
        },
        (err) => {
          setIsDbLoading(false);
          if (isQuotaError(err)) {
            reportWriteError(err, OperationType.GET, 'settings/pharmacy_config');
          } else {
            handleFirestoreError(err, OperationType.GET, 'settings/pharmacy_config');
          }
        }
      )
    );

    // 2. Products catalog (verified signed-in users)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), limit(100)),
        (snap) => {
          const products: Product[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              sku: String(data.sku ?? ''),
              barcode: String(data.barcode ?? ''),
              name: String(data.name ?? ''),
              description: String(data.description ?? ''),
              category: data.category,
              rxRequired: Boolean(data.rxRequired),
              price: Number(data.price ?? 0),
              costPrice: Number(data.costPrice ?? 0),
              reorderThreshold: Number(data.reorderThreshold ?? 0),
              unitLabel: String(data.unitLabel ?? 'units'),
              manufacturer: String(data.manufacturer ?? ''),
            };
          });
          setState((prev) => ({ ...prev, products }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'products')
      )
    );

    // 3. Orders (all for staff, scoped to customerUid for customers)
    const ordersQ = staffAccess
      ? query(collection(db, 'orders'), limit(100))
      : query(collection(db, 'orders'), where('customerUid', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        ordersQ,
        (snap) => {
          const orders: Order[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                channel: data.channel,
                branch: data.branch,
                customerName: String(data.customerName ?? ''),
                items: Array.isArray(data.items) ? data.items : [],
                subtotal: Number(data.subtotal ?? 0),
                discount: Number(data.discount ?? 0),
                tax: Number(data.tax ?? 0),
                total: Number(data.total ?? 0),
                paymentMethod: data.paymentMethod,
                status: data.status,
                createdAt: String(data.createdAtLabel ?? tsToIso(data.createdAt)),
                rxId: data.rxId ? String(data.rxId) : undefined,
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setState((prev) => ({ ...prev, orders }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      )
    );

    // 4. Prescriptions (all for staff, scoped to patientUid for customers)
    const rxQ = staffAccess
      ? query(collection(db, 'prescriptions'), limit(100))
      : query(collection(db, 'prescriptions'), where('patientUid', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        rxQ,
        (snap) => {
          const prescriptions: Prescription[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                orderId: data.orderId ? String(data.orderId) : undefined,
                patientName: String(data.patientName ?? ''),
                prescriber: String(data.prescriber ?? ''),
                prescriberLicense: String(data.prescriberLicense ?? ''),
                issuedDate: String(data.issuedDate ?? TODAY_ISO),
                submittedAgo: String(data.submittedAgo ?? ''),
                submittedTimestamp: Number(data.submittedTimestamp ?? 0),
                summary: String(data.summary ?? ''),
                scanFileName: String(data.scanFileName ?? ''),
                status: data.status,
                items: Array.isArray(data.items) ? data.items : [],
                notes: String(data.notes ?? ''),
                isUrgent: Boolean(data.isUrgent),
                source: data.source,
              };
            })
            .sort((a, b) => a.submittedTimestamp - b.submittedTimestamp);
          setState((prev) => ({ ...prev, prescriptions }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'prescriptions')
      )
    );

    // 5. Deliveries (all for staff, scoped to customerUid for customers)
    const delQ = staffAccess
      ? query(collection(db, 'deliveries'), limit(100))
      : query(collection(db, 'deliveries'), where('customerUid', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        delQ,
        (snap) => {
          const deliveries: DeliveryStop[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              orderId: String(data.orderId ?? ''),
              recipient: String(data.recipient ?? ''),
              phone: String(data.phone ?? ''),
              address: String(data.address ?? ''),
              zone: String(data.zone ?? ''),
              distanceKm: Number(data.distanceKm ?? 0),
              eta: String(data.eta ?? ''),
              rxRequired: Boolean(data.rxRequired),
              paidOnline: Boolean(data.paidOnline),
              amount: Number(data.amount ?? 0),
              codDue: Number(data.codDue ?? 0),
              status: data.status,
              deliveredAt: data.deliveredAt ? String(data.deliveredAt) : undefined,
              proofRecipient: data.proofRecipient ? String(data.proofRecipient) : undefined,
              proofNote: data.proofNote ? String(data.proofNote) : undefined,
              idVerified: data.idVerified !== undefined ? Boolean(data.idVerified) : undefined,
            };
          });
          setState((prev) => ({ ...prev, deliveries }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'deliveries')
      )
    );

    if (staffAccess) {
      // 6. Batches
      unsubs.push(
        onSnapshot(
          query(collection(db, 'batches'), limit(150)),
          (snap) => {
            const batches: Batch[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  batchNo: String(data.batchNo ?? ''),
                  productId: String(data.productId ?? ''),
                  medicine: String(data.medicine ?? ''),
                  supplier: String(data.supplier ?? ''),
                  branch: data.branch,
                  expiryDate: String(data.expiryDate ?? TODAY_ISO),
                  physical: Number(data.physical ?? 0),
                  reserved: Number(data.reserved ?? 0),
                  unitLabel: String(data.unitLabel ?? 'units'),
                  unitCost: Number(data.unitCost ?? 0),
                  quarantined: Boolean(data.quarantined),
                  reorderThreshold: Number(data.reorderThreshold ?? 0),
                  receivedDate: String(data.receivedDate ?? TODAY_ISO),
                };
              })
              .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
            setState((prev) => ({ ...prev, batches }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'batches')
        )
      );

      // 7. Suppliers
      unsubs.push(
        onSnapshot(
          query(collection(db, 'suppliers'), limit(50)),
          (snap) => {
            const suppliers: Supplier[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name ?? ''),
                contactName: String(data.contactName ?? ''),
                phone: String(data.phone ?? ''),
                email: String(data.email ?? ''),
                balanceDue: Number(data.balanceDue ?? 0),
                leadTimeDays: Number(data.leadTimeDays ?? 2),
                activeOrders: Number(data.activeOrders ?? 0),
                status: data.status ?? 'Active',
              };
            });
            setState((prev) => ({ ...prev, suppliers }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
        )
      );

      // 8. Purchase Orders
      unsubs.push(
        onSnapshot(
          query(collection(db, 'purchaseOrders'), limit(100)),
          (snap) => {
            const purchaseOrders: PurchaseOrder[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                supplierId: String(data.supplierId ?? ''),
                supplierName: String(data.supplierName ?? ''),
                productId: String(data.productId ?? ''),
                medicine: String(data.medicine ?? ''),
                qty: Number(data.qty ?? 0),
                unitCost: Number(data.unitCost ?? 0),
                total: Number(data.total ?? 0),
                branch: data.branch,
                expectedDate: String(data.expectedDate ?? TODAY_ISO),
                status: data.status ?? 'Ordered',
              };
            });
            setState((prev) => ({ ...prev, purchaseOrders }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'purchaseOrders')
        )
      );

      // 9. Notifications
      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), limit(40)),
          (snap) => {
            const notifications: NotificationItem[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  title: String(data.title ?? ''),
                  detail: String(data.detail ?? ''),
                  time: String(data.time ?? ''),
                  type: data.type ?? 'info',
                  route: data.route ?? 'dashboard',
                  read: Boolean(data.read),
                };
              })
              .reverse();
            setState((prev) => ({ ...prev, notifications }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
        )
      );

      // 10. Held Sales (only if cashier/pharmacist/admin)
      if (role === 'chief_pharmacist' || role === 'branch_pharmacist' || role === 'cashier') {
        const heldQ =
          role === 'chief_pharmacist'
            ? query(collection(db, 'heldSales'), limit(30))
            : query(collection(db, 'heldSales'), where('ownerUid', '==', uid), limit(30));
        unsubs.push(
          onSnapshot(
            heldQ,
            (snap) => {
              const heldSales: HeldSale[] = snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  customerName: String(data.customerName ?? ''),
                  rxId: data.rxId ? String(data.rxId) : undefined,
                  items: Array.isArray(data.items) ? data.items : [],
                  discount: Number(data.discount ?? 0),
                  paymentMethod: data.paymentMethod ?? 'Card',
                  heldAt: String(data.heldAt ?? ''),
                };
              });
              setState((prev) => ({ ...prev, heldSales }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'heldSales')
          )
        );
      }

      // 11. Stock Returns & Waste Write-Offs (staff)
      unsubs.push(
        onSnapshot(
          query(collection(db, 'stockReturns'), limit(100)),
          (snap) => {
            const stockReturns: StockReturnRecord[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  type: data.type,
                  batchId: String(data.batchId ?? ''),
                  batchNo: String(data.batchNo ?? ''),
                  orderId: String(data.orderId ?? ''),
                  productId: String(data.productId ?? ''),
                  medicine: String(data.medicine ?? ''),
                  qty: Number(data.qty ?? 0),
                  amount: Number(data.amount ?? 0),
                  reason: String(data.reason ?? ''),
                  status: data.status ?? 'Recorded',
                  branch: data.branch,
                  actorName: String(data.actorName ?? ''),
                  createdAtLabel: tsToIso(data.createdAt).slice(0, 16).replace('T', ' '),
                };
              })
              .sort((a, b) => b.createdAtLabel.localeCompare(a.createdAtLabel));
            setState((prev) => ({ ...prev, stockReturns }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'stockReturns')
        )
      );

      // 12. Controlled Substance Ledger (pharmacist/admin only)
      if (role === 'chief_pharmacist' || role === 'branch_pharmacist') {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'controlledLedger'), limit(100)),
            (snap) => {
              const controlledLedger: ControlledLedgerEntry[] = snap.docs
                .map((d) => {
                  const data = d.data();
                  return {
                    id: d.id,
                    productId: String(data.productId ?? ''),
                    medicine: String(data.medicine ?? ''),
                    batchNo: String(data.batchNo ?? ''),
                    qtyDispensed: Number(data.qtyDispensed ?? 0),
                    patientName: String(data.patientName ?? ''),
                    rxId: String(data.rxId ?? ''),
                    pharmacistName: String(data.pharmacistName ?? ''),
                    witnessName: String(data.witnessName ?? ''),
                    branch: data.branch,
                    notes: String(data.notes ?? ''),
                    createdAtLabel: tsToIso(data.createdAt).slice(0, 16).replace('T', ' '),
                  };
                })
                .sort((a, b) => b.createdAtLabel.localeCompare(a.createdAtLabel));
              setState((prev) => ({ ...prev, controlledLedger }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'controlledLedger')
          )
        );
      }
    }

    // 13. Patient profiles (all for staff, scoped to ownerUid for customers)
    const patientsQ = staffAccess
      ? query(collection(db, 'patients'), limit(100))
      : query(collection(db, 'patients'), where('ownerUid', '==', uid), limit(20));
    unsubs.push(
      onSnapshot(
        patientsQ,
        (snap) => {
          const patients: PatientProfile[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerUid: String(data.ownerUid ?? ''),
                fullName: String(data.fullName ?? ''),
                phone: String(data.phone ?? ''),
                dob: String(data.dob ?? '1990-01-01'),
                allergies: Array.isArray(data.allergies) ? data.allergies.map(String) : [],
                chronicConditions: Array.isArray(data.chronicConditions) ? data.chronicConditions.map(String) : [],
                insuranceProvider: String(data.insuranceProvider ?? ''),
                loyaltyPoints: Number(data.loyaltyPoints ?? 0),
                nextRefillDate: String(data.nextRefillDate ?? ''),
                refillMedication: String(data.refillMedication ?? ''),
                notes: String(data.notes ?? ''),
              };
            })
            .sort((a, b) => a.fullName.localeCompare(b.fullName));
          setState((prev) => ({ ...prev, patients }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'patients')
      )
    );

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, uid, role, reportWriteError]);

  // Keep activeRoute synchronized with URL hash (#/admin/..., #/pos, #/store, #/delivery)
  useEffect(() => {
    const applyHash = () => {
      const parsed = hashToRoute(window.location.hash);
      if (parsed) {
        setActiveRouteState(parsed);
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  const setActiveRoute = useCallback((route: RouteId) => {
    setActiveRouteState(route);
    const nextHash = routeToHash(route);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const portalMode: PortalMode = useMemo(() => {
    if (activeRoute === 'online-store') return 'store';
    if (activeRoute === 'pos') return 'pos';
    if (activeRoute === 'delivery') return 'delivery';
    return 'admin';
  }, [activeRoute]);

  const switchPortal = useCallback(
    (portal: PortalMode) => {
      if (portal === 'store') setActiveRoute('online-store');
      else if (portal === 'pos') setActiveRoute('pos');
      else if (portal === 'delivery') setActiveRoute('delivery');
      else setActiveRoute('dashboard');
    },
    [setActiveRoute]
  );

  const signOut = useCallback(async () => {
    await signOutUser();
    pushToast('Signed out cleanly.', 'info');
  }, [pushToast]);

  const initializeSeedData = useCallback(
    async (force = false) => {
      if (!userProfile || !isAdmin) {
        pushToast('Only the Chief Pharmacist can initialize database seed records.', 'warning');
        return;
      }
      setIsSeeding(true);
      try {
        const ran = await seedInitialPharmacyData(userProfile, force);
        if (ran) {
          pushToast(force ? 'Database reset to default pharmacy seed data.' : 'Pharmacy database initialized with live catalog and queues.');
        } else {
          pushToast('Database is already initialized.', 'info');
        }
      } catch (err) {
        reportWriteError(err, OperationType.WRITE, 'batch-seed');
      } finally {
        setIsSeeding(false);
      }
    },
    [userProfile, isAdmin, pushToast, reportWriteError]
  );

  const pendingRxCount = useMemo(
    () => state.prescriptions.filter((p) => p.status === 'Pending' || p.status === 'Under Review').length,
    [state.prescriptions]
  );

  const batchAlertCount = useMemo(
    () =>
      state.batches.filter((b) => {
        const s = getBatchStatus(b, state.settings.expiryWindowDays);
        return s === 'Expired' || s === 'Expiring' || s === 'Low Stock' || s === 'Quarantined';
      }).length,
    [state.batches, state.settings.expiryWindowDays]
  );

  const unreadNotificationCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const getProductStock = useCallback(
    (productId: string, branch?: BranchName) => {
      const candidates = state.batches
        .filter((b) => b.productId === productId && (!branch || b.branch === branch))
        .filter((b) => (state.settings.blockRestricted ? getBatchAvailable(b) > 0 : b.physical - b.reserved > 0))
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      const total = candidates.reduce(
        (sum, b) => sum + (state.settings.blockRestricted ? getBatchAvailable(b) : Math.max(0, b.physical - b.reserved)),
        0
      );
      return { total, earliestBatch: candidates[0] ?? null };
    },
    [state.batches, state.settings.blockRestricted]
  );

  const setActiveBranch = useCallback(
    (branch: BranchName) => {
      setState((prev) => ({ ...prev, activeBranch: branch }));
      if (authUser && isStaff && isSeeded) {
        updateDoc(doc(db, 'settings', 'pharmacy_config'), {
          activeBranch: branch,
          updatedAt: serverTimestamp(),
        }).catch((err) => reportWriteError(err, OperationType.UPDATE, 'settings/pharmacy_config'));
      }
      pushToast(`Switched active branch to ${branch}`, 'info');
    },
    [authUser, isStaff, isSeeded, pushToast, reportWriteError]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
      if (!authUser) return;
      updateDoc(doc(db, 'notifications', sanitizeId(id)), { read: true }).catch((err) =>
        reportWriteError(err, OperationType.UPDATE, `notifications/${id}`)
      );
    },
    [authUser, reportWriteError]
  );

  const markAllNotificationsRead = useCallback(() => {
    const unread = state.notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
    if (!authUser) return;
    const wb = writeBatch(db);
    for (const n of unread) {
      wb.update(doc(db, 'notifications', sanitizeId(n.id)), { read: true });
    }
    wb.commit().catch((err) => reportWriteError(err, OperationType.UPDATE, 'notifications'));
  }, [authUser, state.notifications, reportWriteError]);

  const receiveGoods = useCallback(
    (payload: {
      productId: string;
      batchNo: string;
      supplier: string;
      expiryDate: string;
      qty: number;
      unitCost: number;
      branch: BranchName;
    }) => {
      const product = state.products.find((p) => p.id === payload.productId);
      if (!product || !userProfile) return;
      const batchId = sanitizeId(`bat-${Date.now()}`);
      const newBatch: Batch = {
        id: batchId,
        batchNo: payload.batchNo.trim().toUpperCase(),
        productId: product.id,
        medicine: product.name,
        supplier: payload.supplier.trim() || product.manufacturer,
        branch: payload.branch,
        expiryDate: payload.expiryDate,
        physical: payload.qty,
        reserved: 0,
        unitLabel: product.unitLabel,
        unitCost: payload.unitCost,
        quarantined: false,
        reorderThreshold: product.reorderThreshold,
        receivedDate: getTodayIso(),
      };
      const ntf: NotificationItem = {
        id: sanitizeId(`ntf-${Date.now()}`),
        title: 'Goods received into batch ledger',
        detail: `${payload.qty} ${product.unitLabel} of ${product.name} (${newBatch.batchNo})`,
        time: 'Just now',
        type: 'success',
        route: 'inventory',
        read: false,
      };
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          batches: [newBatch, ...prev.batches],
          notifications: [ntf, ...prev.notifications],
        }));
        pushToast(`Received ${payload.qty} ${product.unitLabel} as batch ${newBatch.batchNo}`);
        return;
      }
      const wb = writeBatch(db);
      wb.set(doc(db, 'batches', batchId), serializeBatch(newBatch));
      wb.set(doc(db, 'notifications', ntf.id), serializeNotification(ntf));
      wb.commit()
        .then(() => {
          pushToast(`Received ${payload.qty} ${product.unitLabel} as batch ${newBatch.batchNo}`);
          logAuditEvent(userProfile, 'RECEIVE_GOODS', 'batch', batchId, ntf.detail, payload.branch).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, `batches/${batchId}`));
    },
    [authUser, state.products, userProfile, pushToast, reportWriteError]
  );

  const transferBranchStock = useCallback(
    (payload: { batchId: string; targetBranch: BranchName; qty: number }) => {
      const source = state.batches.find((b) => b.id === payload.batchId);
      if (!source || !userProfile || payload.qty <= 0 || payload.qty > getBatchAvailable(source)) {
        pushToast('Transfer quantity exceeds eligible available stock.', 'error');
        return false;
      }
      if (source.branch === payload.targetBranch) {
        pushToast('Choose a different destination branch.', 'warning');
        return false;
      }
      if (!authUser) {
        setState((prev) => {
          const existing = prev.batches.find(
            (b) => b.batchNo === source.batchNo && b.branch === payload.targetBranch
          );
          const updated = prev.batches.map((b) => {
            if (b.id === source.id) return { ...b, physical: b.physical - payload.qty };
            if (existing && b.id === existing.id) return { ...b, physical: b.physical + payload.qty };
            return b;
          });
          if (!existing) {
            const targetId = sanitizeId(`bat-tr-${Date.now()}`);
            updated.push({
              ...source,
              id: targetId,
              branch: payload.targetBranch,
              physical: payload.qty,
              reserved: 0,
              receivedDate: getTodayIso(),
            });
          }
          return { ...prev, batches: updated };
        });
        pushToast(`Transferred ${payload.qty} ${source.unitLabel} of ${source.batchNo} to ${payload.targetBranch}`);
        return true;
      }
      const wb = writeBatch(db);
      wb.update(doc(db, 'batches', sanitizeId(source.id)), {
        physical: source.physical - payload.qty,
        updatedAt: serverTimestamp(),
      });
      const existingTarget = state.batches.find(
        (b) => b.batchNo === source.batchNo && b.branch === payload.targetBranch
      );
      if (existingTarget) {
        wb.update(doc(db, 'batches', sanitizeId(existingTarget.id)), {
          physical: existingTarget.physical + payload.qty,
          updatedAt: serverTimestamp(),
        });
      } else {
        const targetId = sanitizeId(`bat-tr-${Date.now()}`);
        wb.set(
          doc(db, 'batches', targetId),
          serializeBatch({
            ...source,
            branch: payload.targetBranch,
            physical: payload.qty,
            reserved: 0,
            receivedDate: getTodayIso(),
          })
        );
      }
      wb.commit()
        .then(() => {
          pushToast(`Transferred ${payload.qty} ${source.unitLabel} of ${source.batchNo} to ${payload.targetBranch}`);
          logAuditEvent(
            userProfile,
            'TRANSFER_STOCK',
            'batch',
            source.id,
            `Transferred ${payload.qty} ${source.unitLabel} of ${source.batchNo} to ${payload.targetBranch}`,
            payload.targetBranch
          ).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, 'batches'));
      return true;
    },
    [authUser, state.batches, userProfile, pushToast, reportWriteError]
  );

  const toggleQuarantineBatch = useCallback(
    (batchId: string) => {
      const batch = state.batches.find((b) => b.id === batchId);
      if (!batch || !userProfile) return;
      const nextVal = !batch.quarantined;
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          batches: prev.batches.map((b) => (b.id === batchId ? { ...b, quarantined: nextVal } : b)),
        }));
        pushToast(
          nextVal
            ? `Batch ${batch.batchNo} placed in quarantine and excluded from FEFO.`
            : `Batch ${batch.batchNo} restored to eligible stock.`,
          nextVal ? 'warning' : 'success'
        );
        return;
      }
      updateDoc(doc(db, 'batches', sanitizeId(batchId)), {
        quarantined: nextVal,
        updatedAt: serverTimestamp(),
      })
        .then(() => {
          pushToast(
            nextVal
              ? `Batch ${batch.batchNo} placed in quarantine and excluded from FEFO.`
              : `Batch ${batch.batchNo} restored to eligible stock.`,
            nextVal ? 'warning' : 'success'
          );
          logAuditEvent(
            userProfile,
            nextVal ? 'QUARANTINE_BATCH' : 'RESTORE_BATCH',
            'batch',
            batchId,
            `${batch.batchNo} quarantined=${nextVal}`,
            batch.branch
          ).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.UPDATE, `batches/${batchId}`));
    },
    [authUser, state.batches, userProfile, pushToast, reportWriteError]
  );

  const adjustBatchQuantity = useCallback(
    (batchId: string, delta: number) => {
      const batch = state.batches.find((b) => b.id === batchId);
      if (!batch) return;
      const nextPhysical = Math.max(batch.reserved, batch.physical + delta);
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          batches: prev.batches.map((b) => (b.id === batchId ? { ...b, physical: nextPhysical } : b)),
        }));
        return;
      }
      updateDoc(doc(db, 'batches', sanitizeId(batchId)), {
        physical: nextPhysical,
        updatedAt: serverTimestamp(),
      }).catch((err) => reportWriteError(err, OperationType.UPDATE, `batches/${batchId}`));
    },
    [authUser, state.batches, reportWriteError]
  );

  const completePosSale = useCallback(
    (payload: {
      customerName: string;
      rxId?: string;
      items: CartItem[];
      discount: number;
      paymentMethod: PaymentMethod;
    }) => {
      if (payload.items.length === 0 || !userProfile) return null;

      const wb = writeBatch(db);
      const workingBatches = state.batches.map((b) => ({ ...b }));
      const changedBatchIds = new Set<string>();
      const orderItems: Order['items'] = [];
      let subtotal = 0;

      for (const line of payload.items) {
        const product = state.products.find((p) => p.id === line.productId);
        if (!product) continue;
        let remaining = line.qty;
        const eligible = workingBatches
          .filter((b) => b.productId === line.productId && getBatchAvailable(b) > 0)
          .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

        const primaryBatch = eligible[0]?.batchNo ?? 'MANUAL';
        for (const batch of eligible) {
          if (remaining <= 0) break;
          const avail = getBatchAvailable(batch);
          const take = Math.min(remaining, avail);
          batch.physical -= take;
          remaining -= take;
          changedBatchIds.add(batch.id);
        }
        subtotal += product.price * line.qty;
        orderItems.push({
          productId: product.id,
          name: product.name,
          batchNo: primaryBatch,
          qty: line.qty,
          unitPrice: product.price,
        });
      }

      const safeDiscount = Math.min(Math.max(0, payload.discount), subtotal);
      const taxable = subtotal - safeDiscount;
      const tax = Number(((taxable * state.settings.taxRate) / 100).toFixed(2));
      const total = Number((taxable + tax).toFixed(2));

      const orderNum = 3110 + state.orders.filter((o) => o.id.startsWith('POS-')).length + Math.floor(Math.random() * 10);
      const orderId = sanitizeId(`POS-${orderNum}-${Date.now().toString().slice(-3)}`);
      const order: Order = {
        id: orderId,
        channel: 'POS #1',
        branch: state.activeBranch,
        customerName: payload.customerName.trim() || 'Walk-in Customer',
        items: orderItems,
        subtotal: Number(subtotal.toFixed(2)),
        discount: Number(safeDiscount.toFixed(2)),
        tax,
        total,
        paymentMethod: payload.paymentMethod,
        status: 'Completed',
        createdAt: getNowTimestamp(),
        rxId: payload.rxId,
      };

      for (const id of changedBatchIds) {
        const updated = workingBatches.find((b) => b.id === id);
        if (updated) {
          wb.update(doc(db, 'batches', sanitizeId(id)), {
            physical: updated.physical,
            updatedAt: serverTimestamp(),
          });
        }
      }
      wb.set(doc(db, 'orders', orderId), serializeOrder(order, userProfile.uid));
      const ntf: NotificationItem = {
        id: sanitizeId(`ntf-${Date.now()}`),
        title: `Sale ${order.id} completed`,
        detail: `${order.customerName} · ${payload.paymentMethod} payment · FEFO deducted`,
        time: 'Just now',
        type: 'success',
        route: 'dashboard',
        read: false,
      };
      wb.set(doc(db, 'notifications', ntf.id), serializeNotification(ntf));

      if (!authUser) {
        setState((prev) => ({
          ...prev,
          batches: workingBatches,
          orders: [order, ...prev.orders],
          notifications: [ntf, ...prev.notifications],
        }));
        pushToast(`Sale ${order.id} completed. Stock updated via FEFO.`);
        return order;
      }

      wb.commit()
        .then(() => {
          pushToast(`Sale ${order.id} completed. Stock updated via FEFO.`);
          logAuditEvent(
            userProfile,
            'COMPLETE_POS_SALE',
            'order',
            orderId,
            `${order.customerName} · ${payload.paymentMethod} · ${total.toFixed(2)}`,
            state.activeBranch
          ).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, `orders/${orderId}`));

      return order;
    },
    [authUser, state.activeBranch, state.batches, state.orders, state.products, state.settings.taxRate, userProfile, pushToast, reportWriteError]
  );

  const holdPosSale = useCallback(
    (sale: Omit<HeldSale, 'id' | 'heldAt'>) => {
      if (!userProfile) return;
      const holdId = sanitizeId(`HOLD-${Date.now().toString().slice(-6)}`);
      const held: HeldSale = {
        ...sale,
        id: holdId,
        heldAt: new Date().toTimeString().slice(0, 5),
      };
      if (!authUser) {
        setState((prev) => ({ ...prev, heldSales: [held, ...prev.heldSales] }));
        pushToast(`Held sale ${held.id} for ${held.customerName}.`, 'info');
        return;
      }
      setDoc(doc(db, 'heldSales', holdId), serializeHeldSale(held, userProfile.uid))
        .then(() => pushToast(`Held sale ${held.id} for ${held.customerName}.`, 'info'))
        .catch((err) => reportWriteError(err, OperationType.CREATE, `heldSales/${holdId}`));
    },
    [authUser, userProfile, pushToast, reportWriteError]
  );

  const removeHeldSale = useCallback(
    (id: string) => {
      if (!authUser) {
        setState((prev) => ({ ...prev, heldSales: prev.heldSales.filter((h) => h.id !== id) }));
        return;
      }
      deleteDoc(doc(db, 'heldSales', sanitizeId(id))).catch((err) =>
        reportWriteError(err, OperationType.DELETE, `heldSales/${id}`)
      );
    },
    [authUser, reportWriteError]
  );

  const toggleShift = useCallback(() => {
    if (!isSeeded) return;
    const nextOpen = !state.shiftOpen;
    const nextNum = nextOpen ? state.shiftNumber + 1 : state.shiftNumber;
    if (!authUser) {
      setState((prev) => ({ ...prev, shiftOpen: nextOpen, shiftNumber: nextNum }));
      if (nextOpen) recordShiftStart(nextNum, Date.now());
      pushToast(
        nextOpen
          ? `Opened Cashier Shift #${nextNum}.`
          : `Cashier Shift #${state.shiftNumber} closed and reconciled.`,
        'info'
      );
      return;
    }
    updateDoc(doc(db, 'settings', 'pharmacy_config'), {
      shiftOpen: nextOpen,
      shiftNumber: nextNum,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        if (nextOpen) recordShiftStart(nextNum, Date.now());
        pushToast(
          nextOpen
            ? `Opened Cashier Shift #${nextNum}.`
            : `Cashier Shift #${state.shiftNumber} closed and reconciled.`,
          'info'
        );
      })
      .catch((err) => reportWriteError(err, OperationType.UPDATE, 'settings/pharmacy_config'));
  }, [authUser, isSeeded, state.shiftOpen, state.shiftNumber, pushToast, reportWriteError]);

  const updateRxStatus = useCallback(
    (id: string, status: RxStatus, notes: string) => {
      if (!userProfile) return;
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          prescriptions: prev.prescriptions.map((p) =>
            p.id === id ? { ...p, status, notes: notes.trim().slice(0, 1000) } : p
          ),
          orders: prev.orders.map((o) =>
            o.rxId === id && o.status !== 'Delivered'
              ? { ...o, status: status === 'Approved' ? 'Ready for Dispatch' : 'Pending Rx' }
              : o
          ),
        }));
        const tone = status === 'Approved' ? 'success' : status === 'Rejected' ? 'error' : 'warning';
        pushToast(`${id} marked as ${status}.`, tone);
        return;
      }
      const wb = writeBatch(db);
      wb.update(doc(db, 'prescriptions', sanitizeId(id)), {
        status,
        notes: notes.trim().slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
      const linkedOrders = state.orders.filter((o) => o.rxId === id && o.status !== 'Delivered');
      for (const o of linkedOrders) {
        wb.update(doc(db, 'orders', sanitizeId(o.id)), {
          status: status === 'Approved' ? 'Ready for Dispatch' : 'Pending Rx',
          updatedAt: serverTimestamp(),
        });
      }
      wb.commit()
        .then(() => {
          const tone = status === 'Approved' ? 'success' : status === 'Rejected' ? 'error' : 'warning';
          pushToast(`${id} marked as ${status}.`, tone);
          logAuditEvent(userProfile, 'UPDATE_RX_STATUS', 'prescription', id, `Status set to ${status}`, state.activeBranch).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.UPDATE, `prescriptions/${id}`));
    },
    [authUser, state.orders, state.activeBranch, userProfile, pushToast, reportWriteError]
  );

  const toggleRxItemChecked = useCallback(
    (rxId: string, productId: string) => {
      const rx = state.prescriptions.find((p) => p.id === rxId);
      if (!rx) return;
      const nextItems = rx.items.map((item) =>
        item.productId === productId ? { ...item, checked: !item.checked } : item
      );
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          prescriptions: prev.prescriptions.map((p) =>
            p.id === rxId ? { ...p, items: nextItems } : p
          ),
        }));
        return;
      }
      updateDoc(doc(db, 'prescriptions', sanitizeId(rxId)), {
        items: nextItems,
        updatedAt: serverTimestamp(),
      }).catch((err) => reportWriteError(err, OperationType.UPDATE, `prescriptions/${rxId}`));
    },
    [authUser, state.prescriptions, reportWriteError]
  );

  const loadRxIntoPos = useCallback(
    (rx: Prescription) => {
      const mapped = rx.items
        .filter((i) => i.checked)
        .map((i) => ({ productId: i.productId, qty: Math.max(1, Math.min(i.qty, 4)) }));
      setPosPreload({
        customerName: rx.patientName,
        rxId: rx.id,
        items: mapped.length ? mapped : [{ productId: rx.items[0].productId, qty: 1 }],
      });
      setActiveRoute('pos');
      pushToast(`Loaded ${rx.id} for ${rx.patientName} into POS.`, 'info');
    },
    [pushToast, setActiveRoute]
  );

  const clearPosPreload = useCallback(() => setPosPreload(null), []);

  const submitOnlineRx = useCallback(
    (payload: {
      patientName: string;
      prescriber: string;
      prescriberLicense: string;
      productId: string;
      qty: number;
      fileName: string;
      notes: string;
    }) => {
      const product = state.products.find((p) => p.id === payload.productId) ?? state.products[0];
      const stock = product ? getProductStock(product.id) : { total: 0, earliestBatch: null };
      const rxId = sanitizeId(`RX-${9042 + state.prescriptions.length}-${Date.now().toString().slice(-3)}`);
      const newRx: Prescription = {
        id: rxId,
        patientName: payload.patientName.trim(),
        prescriber: payload.prescriber.trim() || 'Dr. Alan Mercer',
        prescriberLicense: payload.prescriberLicense.trim() || 'MD-50219',
        issuedDate: getTodayIso(),
        submittedAgo: 'Just now',
        submittedTimestamp: 0,
        summary: `${product?.name ?? 'Prescription item'} (${payload.qty} ${product?.unitLabel ?? 'units'})`,
        scanFileName: payload.fileName || `${rxId.toLowerCase()}_upload.pdf`,
        status: 'Pending',
        isUrgent: true,
        source: 'Online',
        notes: payload.notes,
        items: [
          {
            productId: product?.id ?? 'prod-amx',
            name: product?.name ?? 'Prescription item',
            qty: payload.qty,
            batchNo: stock.earliestBatch?.batchNo ?? 'PENDING',
            available: stock.total,
            checked: true,
          },
        ],
      };
      const patientUid = userProfile?.uid ?? '';
      const wb = writeBatch(db);
      wb.set(doc(db, 'prescriptions', rxId), serializePrescription(newRx, patientUid));
      const ntf: NotificationItem = {
        id: sanitizeId(`ntf-${Date.now()}`),
        title: `New Rx submitted (${rxId})`,
        detail: `${newRx.patientName} · ${product?.name ?? 'Item'}`,
        time: 'Just now',
        type: 'warning',
        route: 'prescriptions',
        read: false,
      };
      wb.set(doc(db, 'notifications', ntf.id), serializeNotification(ntf));
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          prescriptions: [newRx, ...prev.prescriptions],
          notifications: [ntf, ...prev.notifications],
        }));
        pushToast(`Prescription ${rxId} submitted for licensed pharmacist review.`);
        return newRx;
      }
      wb.commit()
        .then(() => pushToast(`Prescription ${rxId} submitted for licensed pharmacist review.`))
        .catch((err) => reportWriteError(err, OperationType.CREATE, `prescriptions/${rxId}`));
      return newRx;
    },
    [authUser, state.prescriptions.length, state.products, userProfile, getProductStock, pushToast, reportWriteError]
  );

  const placeOnlineOrder = useCallback(
    (payload: {
      customerName: string;
      phone: string;
      address: string;
      items: CartItem[];
      paymentMethod: PaymentMethod;
    }) => {
      const orderNum = 8493 + state.orders.filter((o) => o.id.startsWith('ORD-')).length;
      const orderId = sanitizeId(`ORD-${orderNum}-${Date.now().toString().slice(-3)}`);
      const orderItems: Order['items'] = [];
      let subtotal = 0;
      for (const line of payload.items) {
        const product = state.products.find((p) => p.id === line.productId);
        if (!product) continue;
        const { earliestBatch } = getProductStock(product.id);
        subtotal += product.price * line.qty;
        orderItems.push({
          productId: product.id,
          name: product.name,
          batchNo: earliestBatch?.batchNo ?? 'FEFO-AUTO',
          qty: line.qty,
          unitPrice: product.price,
        });
      }
      const tax = Number(((subtotal * state.settings.taxRate) / 100).toFixed(2));
      const total = Number((subtotal + tax).toFixed(2));

      const order: Order = {
        id: orderId,
        channel: 'Online',
        branch: state.activeBranch,
        customerName: payload.customerName.trim(),
        items: orderItems,
        subtotal: Number(subtotal.toFixed(2)),
        discount: 0,
        tax,
        total,
        paymentMethod: payload.paymentMethod,
        status: 'In Transit',
        createdAt: getNowTimestamp(),
      };

      const stopId = sanitizeId(`del-${orderNum}-${Date.now().toString().slice(-3)}`);
      const stop: DeliveryStop = {
        id: stopId,
        orderId,
        recipient: payload.customerName.trim(),
        phone: payload.phone.trim() || '+1 (555) 700-0199',
        address: payload.address.trim() || '204 Elmwood Terrace',
        zone: 'Downtown Zone',
        distanceKm: 2.1,
        eta: '16:35',
        rxRequired: payload.items.some((i) => state.products.find((p) => p.id === i.productId)?.rxRequired),
        paidOnline: payload.paymentMethod !== 'Cash',
        amount: total,
        codDue: payload.paymentMethod === 'Cash' ? total : 0,
        status: 'Queued',
      };

      const customerUid = userProfile?.uid ?? '';
      const wb = writeBatch(db);
      wb.set(doc(db, 'orders', orderId), serializeOrder(order, customerUid));
      wb.set(doc(db, 'deliveries', stopId), serializeDelivery(stop, customerUid));
      const ntf: NotificationItem = {
        id: sanitizeId(`ntf-${Date.now()}`),
        title: `Online order ${orderId} placed`,
        detail: `${order.customerName} · Queued for delivery dispatch`,
        time: 'Just now',
        type: 'info',
        route: 'delivery',
        read: false,
      };
      wb.set(doc(db, 'notifications', ntf.id), serializeNotification(ntf));
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          orders: [order, ...prev.orders],
          deliveries: [stop, ...prev.deliveries],
          notifications: [ntf, ...prev.notifications],
        }));
        pushToast(`Order ${orderId} placed and queued in Delivery Portal.`);
        return order;
      }
      wb.commit()
        .then(() => pushToast(`Order ${orderId} placed and queued in Delivery Portal.`))
        .catch((err) => reportWriteError(err, OperationType.WRITE, `orders/${orderId}`));

      return order;
    },
    [authUser, state.activeBranch, state.orders, state.products, state.settings.taxRate, userProfile, getProductStock, pushToast, reportWriteError]
  );

  const recordProofOfDelivery = useCallback(
    (payload: {
      deliveryId: string;
      recipientName: string;
      idVerified: boolean;
      codCollected: boolean;
      note: string;
    }) => {
      const stop = state.deliveries.find((d) => d.id === payload.deliveryId);
      if (!stop || !userProfile) return;
      const wb = writeBatch(db);
      wb.update(doc(db, 'deliveries', sanitizeId(payload.deliveryId)), {
        status: 'Delivered',
        courierUid: userProfile.uid,
        deliveredAt: new Date().toTimeString().slice(0, 5),
        proofRecipient: payload.recipientName.trim().slice(0, 120),
        proofNote: payload.note.trim().slice(0, 400),
        idVerified: payload.idVerified,
        codDue: payload.codCollected ? 0 : stop.codDue,
        updatedAt: serverTimestamp(),
      });

      const remainingActive = state.deliveries.some(
        (d) => d.id !== payload.deliveryId && d.status === 'In Transit'
      );
      if (!remainingActive) {
        const nextQueued = state.deliveries.find(
          (d) => d.id !== payload.deliveryId && d.status === 'Queued'
        );
        if (nextQueued) {
          wb.update(doc(db, 'deliveries', sanitizeId(nextQueued.id)), {
            status: 'In Transit',
            updatedAt: serverTimestamp(),
          });
        }
      }

      const linkedOrder = state.orders.find((o) => o.id === stop.orderId);
      if (linkedOrder && linkedOrder.status !== 'Delivered') {
        wb.update(doc(db, 'orders', sanitizeId(stop.orderId)), {
          status: 'Delivered',
          updatedAt: serverTimestamp(),
        });
      }

      if (!authUser) {
        const deliveredAt = new Date().toTimeString().slice(0, 5);
        setState((prev) => {
          const remainingActive = prev.deliveries.some(
            (d) => d.id !== payload.deliveryId && d.status === 'In Transit'
          );
          let promoted = false;
          return {
            ...prev,
            deliveries: prev.deliveries.map((d) => {
              if (d.id === payload.deliveryId) {
                return {
                  ...d,
                  status: 'Delivered',
                  deliveredAt,
                  proofRecipient: payload.recipientName.trim().slice(0, 120),
                  proofNote: payload.note.trim().slice(0, 400),
                  idVerified: payload.idVerified,
                  codDue: payload.codCollected ? 0 : d.codDue,
                };
              }
              if (!remainingActive && !promoted && d.status === 'Queued') {
                promoted = true;
                return { ...d, status: 'In Transit' };
              }
              return d;
            }),
            orders: prev.orders.map((o) =>
              o.id === stop.orderId ? { ...o, status: 'Delivered' } : o
            ),
          };
        });
        pushToast(`Proof of delivery recorded for ${stop.orderId}.`);
        return;
      }

      wb.commit()
        .then(() => {
          pushToast(`Proof of delivery recorded for ${stop.orderId}.`);
          logAuditEvent(
            userProfile,
            'RECORD_POD',
            'delivery',
            payload.deliveryId,
            `Delivered ${stop.orderId} to ${payload.recipientName}`,
            state.activeBranch
          ).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.UPDATE, `deliveries/${payload.deliveryId}`));
    },
    [authUser, state.deliveries, state.orders, state.activeBranch, userProfile, pushToast, reportWriteError]
  );

  const addProduct = useCallback(
    (product: Omit<Product, 'id'>) => {
      const id = sanitizeId(`prod-${Date.now()}`);
      if (!authUser) {
        setState((prev) => ({ ...prev, products: [{ ...product, id }, ...prev.products] }));
        pushToast(`Added ${product.name} to catalog.`);
        return;
      }
      setDoc(doc(db, 'products', id), serializeProduct(product))
        .then(() => pushToast(`Added ${product.name} to catalog.`))
        .catch((err) => reportWriteError(err, OperationType.CREATE, `products/${id}`));
    },
    [authUser, pushToast, reportWriteError]
  );

  const updateProduct = useCallback(
    (product: Product) => {
      const id = sanitizeId(product.id);
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          products: prev.products.map((p) => (p.id === product.id ? product : p)),
        }));
        pushToast(`Updated ${product.name}.`);
        return;
      }
      updateDoc(doc(db, 'products', id), serializeProduct(product))
        .then(() => pushToast(`Updated ${product.name}.`))
        .catch((err) => reportWriteError(err, OperationType.UPDATE, `products/${id}`));
    },
    [authUser, pushToast, reportWriteError]
  );

  const createPurchaseOrder = useCallback(
    (payload: { supplierId: string; productId: string; qty: number; expectedDate: string }) => {
      const supplier = state.suppliers.find((s) => s.id === payload.supplierId);
      const product = state.products.find((p) => p.id === payload.productId);
      if (!supplier || !product || !userProfile) return;
      const poId = sanitizeId(`PO-${4109 + state.purchaseOrders.length}-${Date.now().toString().slice(-3)}`);
      const po: PurchaseOrder = {
        id: poId,
        supplierId: supplier.id,
        supplierName: supplier.name,
        productId: product.id,
        medicine: product.name,
        qty: payload.qty,
        unitCost: product.costPrice,
        total: Number((payload.qty * product.costPrice).toFixed(2)),
        branch: state.activeBranch,
        expectedDate: payload.expectedDate,
        status: 'Ordered',
      };
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          purchaseOrders: [po, ...prev.purchaseOrders],
          suppliers: prev.suppliers.map((s) =>
            s.id === supplier.id ? { ...s, activeOrders: s.activeOrders + 1 } : s
          ),
        }));
        pushToast(`Created purchase order ${po.id} with ${supplier.name}.`);
        return;
      }
      const wb = writeBatch(db);
      wb.set(doc(db, 'purchaseOrders', poId), serializePurchaseOrder(po));
      wb.update(doc(db, 'suppliers', sanitizeId(supplier.id)), {
        activeOrders: supplier.activeOrders + 1,
        updatedAt: serverTimestamp(),
      });
      wb.commit()
        .then(() => {
          pushToast(`Created purchase order ${po.id} with ${supplier.name}.`);
          logAuditEvent(userProfile, 'CREATE_PO', 'purchaseOrder', poId, `${po.qty}x ${po.medicine}`, state.activeBranch).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, `purchaseOrders/${poId}`));
    },
    [authUser, state.activeBranch, state.products, state.purchaseOrders.length, state.suppliers, userProfile, pushToast, reportWriteError]
  );

  const receivePurchaseOrder = useCallback(
    (poId: string) => {
      const po = state.purchaseOrders.find((p) => p.id === poId);
      if (!po || po.status === 'Received' || !userProfile) return;
      const prefix = po.medicine.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X');
      const batchNo = `${prefix}-${2720 + state.batches.length}`;
      const product = state.products.find((p) => p.id === po.productId);
      const batchId = sanitizeId(`bat-po-${Date.now()}`);
      const newBatch: Batch = {
        id: batchId,
        batchNo,
        productId: po.productId,
        medicine: po.medicine,
        supplier: po.supplierName,
        branch: po.branch,
        expiryDate: '2028-11-30',
        physical: po.qty,
        reserved: 0,
        unitLabel: product?.unitLabel ?? 'units',
        unitCost: po.unitCost,
        quarantined: false,
        reorderThreshold: product?.reorderThreshold ?? 40,
        receivedDate: getTodayIso(),
      };
      const supplier = state.suppliers.find((s) => s.id === po.supplierId);
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          batches: [newBatch, ...prev.batches],
          purchaseOrders: prev.purchaseOrders.map((p) =>
            p.id === poId ? { ...p, status: 'Received' } : p
          ),
          suppliers: supplier
            ? prev.suppliers.map((s) =>
                s.id === supplier.id ? { ...s, activeOrders: Math.max(0, s.activeOrders - 1) } : s
              )
            : prev.suppliers,
        }));
        pushToast(`Received ${po.id} into batch ${batchNo}.`);
        return;
      }
      const wb = writeBatch(db);
      wb.set(doc(db, 'batches', batchId), serializeBatch(newBatch));
      wb.update(doc(db, 'purchaseOrders', sanitizeId(poId)), {
        status: 'Received',
        updatedAt: serverTimestamp(),
      });
      if (supplier) {
        wb.update(doc(db, 'suppliers', sanitizeId(supplier.id)), {
          activeOrders: Math.max(0, supplier.activeOrders - 1),
          updatedAt: serverTimestamp(),
        });
      }
      wb.commit()
        .then(() => {
          pushToast(`Received ${po.id} into batch ${batchNo}.`);
          logAuditEvent(userProfile, 'RECEIVE_PO', 'purchaseOrder', poId, `Received into ${batchNo}`, po.branch).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, `purchaseOrders/${poId}`));
    },
    [authUser, state.batches.length, state.products, state.purchaseOrders, state.suppliers, userProfile, pushToast, reportWriteError]
  );

  const updateSettings = useCallback(
    (settings: PharmacySettings) => {
      if (!userProfile) return;
      if (!authUser) {
        setState((prev) => ({ ...prev, settings, lastSavedAt: new Date().toISOString() }));
        pushToast('Settings saved locally.');
        return;
      }
      const ref = doc(db, 'settings', 'pharmacy_config');
      const payload = serializeConfig(settings, {
        activeBranch: state.activeBranch,
        shiftNumber: state.shiftNumber,
        shiftOpen: state.shiftOpen,
        shiftOpeningFloat: state.shiftOpeningFloat,
        seeded: isSeeded,
      });
      setDoc(ref, payload)
        .then(() => {
          pushToast('Settings saved to cloud database.');
          logAuditEvent(userProfile, 'UPDATE_SETTINGS', 'settings', 'pharmacy_config', 'Updated pharmacy configuration', state.activeBranch).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, 'settings/pharmacy_config'));
    },
    [authUser, state.activeBranch, state.shiftNumber, state.shiftOpen, state.shiftOpeningFloat, isSeeded, userProfile, pushToast, reportWriteError]
  );

  const savePatientProfile = useCallback(
    (patient: Omit<PatientProfile, 'id'> & { id?: string }) => {
      if (!userProfile) return;
      const id = sanitizeId(patient.id || `pat-${Date.now()}`);
      if (!authUser) {
        const record: PatientProfile = {
          ...patient,
          id,
          ownerUid: patient.ownerUid || '',
        };
        setState((prev) => ({
          ...prev,
          patients: patient.id
            ? prev.patients.map((p) => (p.id === patient.id ? record : p))
            : [record, ...prev.patients],
        }));
        pushToast(patient.id ? `Updated profile for ${patient.fullName}.` : `Created patient profile for ${patient.fullName}.`);
        return;
      }
      const payload = serializePatient({
        ...patient,
        ownerUid: patient.ownerUid || (isStaff ? '' : userProfile.uid),
      });
      setDoc(doc(db, 'patients', id), payload)
        .then(() => {
          pushToast(patient.id ? `Updated profile for ${patient.fullName}.` : `Created patient profile for ${patient.fullName}.`);
          if (isStaff) {
            logAuditEvent(userProfile, patient.id ? 'UPDATE_PATIENT' : 'CREATE_PATIENT', 'patient', id, patient.fullName, state.activeBranch).catch(() => {});
          }
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, `patients/${id}`));
    },
    [authUser, userProfile, isStaff, state.activeBranch, pushToast, reportWriteError]
  );

  const recordStockReturn = useCallback(
    (entry: Omit<StockReturnRecord, 'id' | 'createdAtLabel' | 'actorName' | 'branch'>) => {
      if (!userProfile) return;
      const id = sanitizeId(`ret-${Date.now()}`);
      if (!authUser) {
        const localRec: StockReturnRecord = {
          ...entry,
          id,
          actorName: userProfile.displayName,
          branch: state.activeBranch,
          createdAtLabel: getNowTimestamp(),
        };
        setState((prev) => ({
          ...prev,
          stockReturns: [localRec, ...prev.stockReturns],
          batches:
            entry.type === 'Waste Write-Off' && entry.batchId
              ? prev.batches.map((b) =>
                  b.id === entry.batchId
                    ? { ...b, physical: Math.max(b.reserved, b.physical - entry.qty) }
                    : b
                )
              : prev.batches,
        }));
        pushToast(`${entry.type} recorded for ${entry.medicine} (${entry.qty} units).`);
        return;
      }
      const wb = writeBatch(db);
      wb.set(
        doc(db, 'stockReturns', id),
        serializeStockReturn(
          {
            ...entry,
            actorName: userProfile.displayName,
            branch: state.activeBranch,
          },
          userProfile.uid
        )
      );
      if (entry.type === 'Waste Write-Off' && entry.batchId) {
        const targetBatch = state.batches.find((b) => b.id === entry.batchId);
        if (targetBatch) {
          const nextPhysical = Math.max(targetBatch.reserved, targetBatch.physical - entry.qty);
          wb.update(doc(db, 'batches', sanitizeId(targetBatch.id)), {
            physical: nextPhysical,
            updatedAt: serverTimestamp(),
          });
        }
      }
      wb.commit()
        .then(() => {
          pushToast(`${entry.type} recorded for ${entry.medicine} (${entry.qty} units).`);
          logAuditEvent(
            userProfile,
            entry.type === 'Waste Write-Off' ? 'WASTE_WRITE_OFF' : entry.type === 'Customer Refund' ? 'CUSTOMER_REFUND' : 'SUPPLIER_RMA',
            'stockReturn',
            id,
            `${entry.qty}x ${entry.medicine} · ${entry.reason}`,
            state.activeBranch
          ).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.WRITE, `stockReturns/${id}`));
    },
    [authUser, userProfile, state.activeBranch, state.batches, pushToast, reportWriteError]
  );

  const updateStockReturnStatus = useCallback(
    (id: string, status: StockReturnStatus) => {
      if (!userProfile) return;
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          stockReturns: prev.stockReturns.map((r) => (r.id === id ? { ...r, status } : r)),
        }));
        pushToast(`Return ${id} marked as ${status}.`);
        return;
      }
      updateDoc(doc(db, 'stockReturns', sanitizeId(id)), { status })
        .then(() => {
          pushToast(`Return ${id} marked as ${status}.`);
          logAuditEvent(userProfile, 'UPDATE_RETURN_STATUS', 'stockReturn', id, `Status set to ${status}`, state.activeBranch).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.UPDATE, `stockReturns/${id}`));
    },
    [authUser, userProfile, state.activeBranch, pushToast, reportWriteError]
  );

  const addControlledLedgerEntry = useCallback(
    (entry: Omit<ControlledLedgerEntry, 'id' | 'createdAtLabel' | 'branch'>) => {
      if (!userProfile) return;
      const id = sanitizeId(`ctl-${Date.now()}`);
      if (!authUser) {
        const localEntry: ControlledLedgerEntry = {
          ...entry,
          id,
          branch: state.activeBranch,
          createdAtLabel: getNowTimestamp(),
        };
        setState((prev) => ({
          ...prev,
          controlledLedger: [localEntry, ...prev.controlledLedger],
        }));
        pushToast(`Controlled dispensing logged for ${entry.patientName} (witnessed by ${entry.witnessName}).`);
        return;
      }
      setDoc(
        doc(db, 'controlledLedger', id),
        serializeControlledEntry({ ...entry, branch: state.activeBranch }, userProfile.uid)
      )
        .then(() => {
          pushToast(`Controlled dispensing logged for ${entry.patientName} (witnessed by ${entry.witnessName}).`);
          logAuditEvent(
            userProfile,
            'CONTROLLED_DISPENSE',
            'controlledLedger',
            id,
            `${entry.qtyDispensed}x ${entry.medicine} · Witness: ${entry.witnessName}`,
            state.activeBranch
          ).catch(() => {});
        })
        .catch((err) => reportWriteError(err, OperationType.CREATE, `controlledLedger/${id}`));
    },
    [authUser, userProfile, state.activeBranch, pushToast, reportWriteError]
  );

  const resetDemoData = useCallback(() => {
    if (!authUser) {
      window.localStorage.removeItem(LOCAL_STATE_KEY);
      setState(INITIAL_STATE);
      pushToast('Reset local pharmacy data to defaults.', 'info');
      return;
    }
    initializeSeedData(true);
  }, [authUser, initializeSeedData, pushToast]);

  const value = useMemo<PharmacyContextValue>(
    () => ({
      state,
      activeRoute,
      portalMode,
      setActiveRoute,
      switchPortal,
      globalSearch,
      setGlobalSearch,
      posPreload,
      clearPosPreload,
      toasts,
      pushToast,
      dismissToast,
      authReady,
      authUser,
      userProfile,
      isAdmin,
      isStaff,
      isDbOffline,
      isSeeded,
      isDbLoading,
      isSeeding,
      signOut,
      initializeSeedData,
      pendingRxCount,
      batchAlertCount,
      unreadNotificationCount,
      getProductStock,
      setActiveBranch,
      markNotificationRead,
      markAllNotificationsRead,
      receiveGoods,
      transferBranchStock,
      toggleQuarantineBatch,
      adjustBatchQuantity,
      completePosSale,
      holdPosSale,
      removeHeldSale,
      toggleShift,
      updateRxStatus,
      toggleRxItemChecked,
      loadRxIntoPos,
      submitOnlineRx,
      placeOnlineOrder,
      recordProofOfDelivery,
      addProduct,
      updateProduct,
      createPurchaseOrder,
      receivePurchaseOrder,
      updateSettings,
      savePatientProfile,
      recordStockReturn,
      updateStockReturnStatus,
      addControlledLedgerEntry,
      resetDemoData,
    }),
    [
      state,
      activeRoute,
      portalMode,
      setActiveRoute,
      switchPortal,
      globalSearch,
      posPreload,
      clearPosPreload,
      toasts,
      pushToast,
      dismissToast,
      authReady,
      authUser,
      userProfile,
      isAdmin,
      isStaff,
      isDbOffline,
      isSeeded,
      isDbLoading,
      isSeeding,
      signOut,
      initializeSeedData,
      pendingRxCount,
      batchAlertCount,
      unreadNotificationCount,
      getProductStock,
      setActiveBranch,
      markNotificationRead,
      markAllNotificationsRead,
      receiveGoods,
      transferBranchStock,
      toggleQuarantineBatch,
      adjustBatchQuantity,
      completePosSale,
      holdPosSale,
      removeHeldSale,
      toggleShift,
      updateRxStatus,
      toggleRxItemChecked,
      loadRxIntoPos,
      submitOnlineRx,
      placeOnlineOrder,
      recordProofOfDelivery,
      addProduct,
      updateProduct,
      createPurchaseOrder,
      receivePurchaseOrder,
      updateSettings,
      savePatientProfile,
      recordStockReturn,
      updateStockReturnStatus,
      addControlledLedgerEntry,
      resetDemoData,
    ]
  );

  return <PharmacyContext.Provider value={value}>{children}</PharmacyContext.Provider>;
}

export function usePharmacy() {
  const ctx = useContext(PharmacyContext);
  if (!ctx) throw new Error('usePharmacy must be used within PharmacyProvider');
  return ctx;
}
