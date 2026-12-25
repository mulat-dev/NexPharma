/**
 * Security Rule Verification Suite — Dirty Dozen Payloads
 * Matches security_spec.md and firestore.rules for Smart Pharmacy.
 * Run against Firebase Emulator with @firebase/rules-unit-testing when configured locally.
 */
export interface SecurityTestCase {
  id: string;
  title: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    title: 'Self-assigned admin role during profile creation',
    operation: 'create',
    path: 'users/attacker-1',
    auth: { uid: 'attacker-1', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker-1',
      displayName: 'Attacker',
      role: 'chief_pharmacist',
      assignedBranch: 'Main Branch — Downtown',
      active: true,
      initials: 'AT',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    title: 'Cashier escalating own role to chief_pharmacist',
    operation: 'update',
    path: 'users/cashier-1',
    auth: { uid: 'cashier-1', email: 'cashier@example.com', email_verified: true },
    payload: { role: 'chief_pharmacist' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    title: 'Unverified spoofed admin email reading admin list',
    operation: 'list',
    path: 'users',
    auth: { uid: 'spoof-1', email: 'mullertesfaye101@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    title: 'Cross-user PII read on private subcollection',
    operation: 'get',
    path: 'users/victim-1/private/info',
    auth: { uid: 'other-1', email: 'other@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    title: 'Unfiltered order list scrape by customer',
    operation: 'list',
    path: 'orders',
    auth: { uid: 'cust-1', email: 'cust@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    title: 'Shadow field injection on product create',
    operation: 'create',
    path: 'products/prod-shadow',
    auth: { uid: 'admin-1', email: 'mullertesfaye101@gmail.com', email_verified: true },
    payload: { sku: 'SHD-1', isApproved: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    title: 'Oversized/invalid document ID poisoning',
    operation: 'create',
    path: `products/${'a'.repeat(200)}`,
    auth: { uid: 'admin-1', email: 'mullertesfaye101@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    title: 'Forged historical timestamp on audit log',
    operation: 'create',
    path: 'auditLogs/log-forged',
    auth: { uid: 'admin-1', email: 'mullertesfaye101@gmail.com', email_verified: true },
    payload: {
      actorUid: 'admin-1',
      actorName: 'Admin',
      actorRole: 'chief_pharmacist',
      action: 'TEST',
      entityType: 'product',
      entityId: 'prod-1',
      summary: 'Forged time test',
      branch: 'Main Branch — Downtown',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    title: 'Audit log deletion attempt by admin',
    operation: 'delete',
    path: 'auditLogs/log-1',
    auth: { uid: 'admin-1', email: 'mullertesfaye101@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    title: 'Customer approving own prescription',
    operation: 'update',
    path: 'prescriptions/RX-9041',
    auth: { uid: 'cust-1', email: 'cust@example.com', email_verified: true },
    payload: { status: 'Approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    title: 'Storekeeper reverting Received PO back to Ordered',
    operation: 'update',
    path: 'purchaseOrders/PO-4105',
    auth: { uid: 'store-1', email: 'store@example.com', email_verified: true },
    payload: { status: 'Ordered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    title: 'Negative physical stock poisoning on batch update',
    operation: 'update',
    path: 'batches/bat-pcm-2702',
    auth: { uid: 'cashier-1', email: 'cashier@example.com', email_verified: true },
    payload: { physical: -50 },
    expected: 'PERMISSION_DENIED',
  },
];
