export type RouteId =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'pos'
  | 'purchases'
  | 'online-store'
  | 'prescriptions'
  | 'patients'
  | 'returns'
  | 'compliance'
  | 'delivery'
  | 'accounting'
  | 'settings';

export type BranchName =
  | 'Main Branch — Downtown'
  | 'Northside Clinic Branch'
  | 'Westgate Express';

export type BatchStatus = 'Eligible' | 'Expiring' | 'Expired' | 'Low Stock' | 'Quarantined';

export type ProductCategory =
  | 'Pain & Fever'
  | 'Antibiotics'
  | 'Diabetes Care'
  | 'Heart & BP'
  | 'Vitamins'
  | 'First Aid'
  | 'Allergy & Cold'
  | 'Digestive Health';

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  description: string;
  category: ProductCategory;
  rxRequired: boolean;
  price: number;
  costPrice: number;
  reorderThreshold: number;
  unitLabel: string;
  manufacturer: string;
}

export interface Batch {
  id: string;
  batchNo: string;
  productId: string;
  medicine: string;
  supplier: string;
  branch: BranchName;
  expiryDate: string; // YYYY-MM-DD
  physical: number;
  reserved: number;
  unitLabel: string;
  unitCost: number;
  quarantined?: boolean;
  reorderThreshold: number;
  receivedDate: string;
}

export type OrderChannel = 'POS #1' | 'POS #2' | 'Online';
export type OrderStatus = 'Completed' | 'In Transit' | 'Pending Rx' | 'Ready for Dispatch' | 'Delivered';
export type PaymentMethod = 'Card' | 'Cash' | 'Mobile' | 'Insurance';

export interface OrderItem {
  productId: string;
  name: string;
  batchNo: string;
  qty: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  channel: OrderChannel;
  branch: BranchName;
  customerName: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  createdAt: string; // ISO or readable date-time
  rxId?: string;
}

export type RxStatus = 'Pending' | 'Under Review' | 'Approved' | 'Clarify' | 'Rejected';

export interface PrescriptionItem {
  productId: string;
  name: string;
  qty: number;
  batchNo: string;
  available: number;
  checked: boolean;
}

export interface Prescription {
  id: string;
  orderId?: string;
  patientName: string;
  prescriber: string;
  prescriberLicense: string;
  issuedDate: string;
  submittedAgo: string;
  submittedTimestamp: number;
  summary: string;
  scanFileName: string;
  status: RxStatus;
  items: PrescriptionItem[];
  notes: string;
  isUrgent?: boolean;
  source: 'Online' | 'Walk-in';
}

export type DeliveryStatus = 'In Transit' | 'Queued' | 'Delivered';

export interface DeliveryStop {
  id: string;
  orderId: string;
  recipient: string;
  phone: string;
  address: string;
  zone: string;
  distanceKm: number;
  eta: string;
  rxRequired: boolean;
  paidOnline: boolean;
  amount: number;
  codDue: number;
  status: DeliveryStatus;
  deliveredAt?: string;
  proofRecipient?: string;
  proofNote?: string;
  idVerified?: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  balanceDue: number;
  leadTimeDays: number;
  activeOrders: number;
  status: 'Active' | 'On Hold';
}

export interface PurchaseOrder {
  id: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  medicine: string;
  qty: number;
  unitCost: number;
  total: number;
  branch: BranchName;
  expectedDate: string;
  status: 'Ordered' | 'In Transit' | 'Received';
}

export interface CartItem {
  productId: string;
  qty: number;
}

export interface HeldSale {
  id: string;
  customerName: string;
  rxId?: string;
  items: CartItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  heldAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  type: 'warning' | 'error' | 'info' | 'success';
  route: RouteId;
  read: boolean;
}

export interface PharmacySettings {
  pharmacyName: string;
  licenseId: string;
  currency: 'ETB' | 'USD' | 'EUR' | 'GBP';
  taxRate: number;
  enforceFefo: boolean;
  blockRestricted: boolean;
  expiryWindowDays: number;
  reservationTtlMin: number;
  requirePharmacistVerification: boolean;
  privateSignedStorage: boolean;
  enforceMfa: boolean;
  branchScopedAccess: boolean;
  sessionTimeoutMin: number;
  printerCounterName: string;
  barcodePrinterName: string;
}

export interface PharmacyState {
  activeBranch: BranchName;
  products: Product[];
  batches: Batch[];
  orders: Order[];
  prescriptions: Prescription[];
  deliveries: DeliveryStop[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  heldSales: HeldSale[];
  notifications: NotificationItem[];
  patients: PatientProfile[];
  stockReturns: StockReturnRecord[];
  controlledLedger: ControlledLedgerEntry[];
  settings: PharmacySettings;
  shiftNumber: number;
  shiftOpen: boolean;
  shiftOpeningFloat: number;
  lastSavedAt: string;
}

export interface PatientProfile {
  id: string;
  ownerUid: string;
  fullName: string;
  phone: string;
  dob: string; // YYYY-MM-DD
  allergies: string[];
  chronicConditions: string[];
  insuranceProvider: string;
  loyaltyPoints: number;
  nextRefillDate: string; // YYYY-MM-DD or ''
  refillMedication: string;
  notes: string;
}

export type StockReturnType = 'Waste Write-Off' | 'Customer Refund' | 'Supplier RMA';
export type StockReturnStatus = 'Recorded' | 'Approved' | 'Closed';

export interface StockReturnRecord {
  id: string;
  type: StockReturnType;
  batchId: string;
  batchNo: string;
  orderId: string;
  productId: string;
  medicine: string;
  qty: number;
  amount: number;
  reason: string;
  status: StockReturnStatus;
  branch: BranchName;
  actorName: string;
  createdAtLabel: string;
}

export interface ControlledLedgerEntry {
  id: string;
  productId: string;
  medicine: string;
  batchNo: string;
  qtyDispensed: number;
  patientName: string;
  rxId: string;
  pharmacistName: string;
  witnessName: string;
  branch: BranchName;
  notes: string;
  createdAtLabel: string;
}

export type UserRole =
  | 'chief_pharmacist'
  | 'branch_pharmacist'
  | 'storekeeper'
  | 'cashier'
  | 'delivery_courier'
  | 'accountant'
  | 'customer';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  assignedBranch: BranchName;
  active: boolean;
  initials: string;
  email?: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  branch: string;
  createdAtLabel: string;
}

