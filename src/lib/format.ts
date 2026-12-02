import type { OrderStatus } from '../api/types';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdShort = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 0 });

/** Formats integer cents as dollars, e.g. 4900 → "$49.00". */
export const money = (cents: number) => usd.format(cents / 100);
export const moneyShort = (cents: number) => usdShort.format(cents / 100);

/** Parses what a person types in a price field ("12", "12.5", "$1,299.99") into cents, or null if it isn't a price. */
export function parseMoney(input: string): number | null {
  const s = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export const centsToInput = (cents: number) => (cents / 100).toFixed(2);

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Pending payment', paid: 'Paid', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded',
};

/** Button text for moving an order to a status. */
export const ACTION_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Reopen', paid: 'Mark as paid', shipped: 'Mark as shipped', delivered: 'Mark as delivered', cancelled: 'Cancel order', refunded: 'Refund',
};

/** YYYY-MM-DD in UTC, as the sales report API expects. */
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export function lastNDays(n: number, today = new Date()): { from: string; to: string } {
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - (n - 1));
  return { from: isoDay(from), to: isoDay(today) };
}
