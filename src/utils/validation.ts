import type {
  BranchName,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  ProductCategory,
  RouteId,
  RxStatus,
  DeliveryStatus,
} from '../types';

export const BLUEPRINT_LIMITS = {
  idMax: 128,
  displayNameMax: 100,
  initialsMax: 4,
  emailMax: 200,
  phoneMax: 40,
  addressMax: 240,
  pharmacyNameMax: 160,
  licenseIdMax: 64,
  printerNameMax: 120,
  skuMax: 64,
  barcodeMax: 64,
  productNameMax: 160,
  descriptionMax: 400,
  unitLabelMax: 32,
  manufacturerMax: 120,
  batchNoMax: 64,
  supplierMax: 120,
  customerNameMax: 120,
  createdAtLabelMax: 40,
  rxIdMax: 64,
  prescriberMax: 120,
  prescriberLicenseMax: 64,
  submittedAgoMax: 40,
  summaryMax: 240,
  scanFileNameMax: 160,
  notesMax: 1000,
  zoneMax: 80,
  etaMax: 20,
  proofNoteMax: 400,
  notificationTitleMax: 140,
  notificationDetailMax: 320,
  notificationTimeMax: 40,
  auditActionMax: 80,
  auditEntityTypeMax: 60,
  auditSummaryMax: 320,
  reasonMax: 320,
  allergyMax: 60,
  maxAllergies: 20,
  insuranceMax: 80,
  maxOrderItems: 50,
  maxRxItems: 30,
  maxHeldItems: 50,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export function clampStr(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function sanitizeId(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, BLUEPRINT_LIMITS.idMax);
  return cleaned || `doc-${Date.now()}`;
}

export function isValidIsoDate(value: string): boolean {
  return DATE_PATTERN.test(value);
}

export function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export const ALLOWED_BRANCHES: BranchName[] = [
  'Main Branch — Downtown',
  'Northside Clinic Branch',
  'Westgate Express',
];

export const ALLOWED_CATEGORIES: ProductCategory[] = [
  'Pain & Fever',
  'Antibiotics',
  'Diabetes Care',
  'Heart & BP',
  'Vitamins',
  'First Aid',
  'Allergy & Cold',
  'Digestive Health',
];

export const ALLOWED_CHANNELS: OrderChannel[] = ['POS #1', 'POS #2', 'Online'];
export const ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  'Completed',
  'In Transit',
  'Pending Rx',
  'Ready for Dispatch',
  'Delivered',
];
export const ALLOWED_PAYMENT_METHODS: PaymentMethod[] = ['Card', 'Cash', 'Mobile', 'Insurance'];
export const ALLOWED_RX_STATUSES: RxStatus[] = [
  'Pending',
  'Under Review',
  'Approved',
  'Clarify',
  'Rejected',
];
export const ALLOWED_DELIVERY_STATUSES: DeliveryStatus[] = ['In Transit', 'Queued', 'Delivered'];
export const ALLOWED_ROUTES: RouteId[] = [
  'dashboard',
  'products',
  'inventory',
  'pos',
  'purchases',
  'online-store',
  'prescriptions',
  'patients',
  'returns',
  'compliance',
  'delivery',
  'accounting',
  'settings',
];
