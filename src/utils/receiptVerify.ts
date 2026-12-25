import type { Order, PharmacySettings } from '../types';

export interface VerifyReceiptParams {
  orderId: string;
  total: string;
  currency: PharmacySettings['currency'];
  paymentMethod: string;
  date: string;
  branch: string;
  licenseId: string;
  pharmacyName: string;
  itemCount: number;
  ref?: string;
}

export function buildVerifyReceiptUrl(
  order: Order,
  settings: PharmacySettings,
  paymentRef?: string
): string {
  const params = new URLSearchParams({
    t: order.total.toFixed(2),
    c: settings.currency,
    p: order.paymentMethod,
    d: order.createdAt,
    b: order.branch.split('—')[0].trim(),
    l: settings.licenseId,
    n: String(order.items.reduce((sum, i) => sum + i.qty, 0)),
  });
  if (paymentRef && paymentRef.trim()) {
    params.set('r', paymentRef.trim().slice(0, 32));
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/verify/${encodeURIComponent(order.id)}?${params.toString()}`;
}

export function parseVerifyHash(hash: string): VerifyReceiptParams | null {
  if (!hash.startsWith('#/verify/')) return null;
  const raw = hash.slice('#/verify/'.length);
  const [orderPart, queryPart = ''] = raw.split('?');
  const orderId = decodeURIComponent(orderPart || '').trim();
  if (!orderId) return null;
  const params = new URLSearchParams(queryPart);
  const cur = params.get('c');
  const currency: PharmacySettings['currency'] =
    cur === 'USD' || cur === 'EUR' || cur === 'GBP' || cur === 'ETB' ? cur : 'ETB';
  return {
    orderId,
    total: params.get('t') ?? '0.00',
    currency,
    paymentMethod: params.get('p') ?? 'Card',
    date: params.get('d') ?? '',
    branch: params.get('b') ?? 'NexPharma',
    licenseId: params.get('l') ?? '',
    pharmacyName: 'NexPharma',
    itemCount: Number(params.get('n') ?? '0') || 0,
    ref: params.get('r') ?? undefined,
  };
}
