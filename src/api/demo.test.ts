import { describe, expect, it } from 'vitest';
import { createDemoApi, DEMO_LOGIN, seedState } from './demo';
import { ApiError, TRANSITIONS } from './types';

const NOW = new Date('2026-12-01T12:00:00Z');
const api = () => createDemoApi({ storage: null, latency: 0, now: () => NOW });
const valid = { sku: 'NEW-1', name: 'New Thing', category: 'Home', description: '', price_cents: 1999, stock: 3 };

describe('demo API', () => {
  it('signs in only with the demo credentials', async () => {
    const a = api();
    await expect(a.login(DEMO_LOGIN.email, 'wrong')).rejects.toMatchObject({ status: 401 });
    const s = await a.login(' Admin@ShopFlow.dev ', DEMO_LOGIN.password);
    expect(s.user.role).toBe('admin');
  });

  it('seeds the same data every time, with no duplicate order lines', () => {
    const a = seedState(NOW), b = seedState(NOW);
    expect(a).toEqual(b);
    for (const o of a.orders) {
      const ids = o.items.map((i) => i.productId);
      expect(new Set(ids).size).toBe(ids.length);
      expect(o.total_cents).toBe(o.subtotal_cents - o.discount_cents);
    }
  });

  it('searches, filters, sorts and paginates products', async () => {
    const a = api();
    const page1 = await a.listProducts({ pageSize: 10 });
    expect(page1).toMatchObject({ page: 1, pageSize: 10, total: 24, totalPages: 3 });
    expect(page1.items[0]!.id).toBe(24); // newest first

    const search = await a.listProducts({ q: 'mug' });
    expect(search.items.map((p) => p.name)).toEqual(['Ceramic Mug']);

    const cheapFirst = await a.listProducts({ category: 'Sport', sort: 'price_asc' });
    const prices = cheapFirst.items.map((p) => p.price_cents);
    expect(prices).toEqual([...prices].sort((x, y) => x - y));
    expect(cheapFirst.items.every((p) => p.category === 'Sport')).toBe(true);

    const inStock = await a.listProducts({ inStock: true, pageSize: 100 });
    expect(inStock.items.every((p) => p.stock > 0)).toBe(true);
    expect(inStock.total).toBe(23); // the Wool Beanie is sold out

    await expect(a.listProducts({ pageSize: 101 })).rejects.toBeInstanceOf(ApiError);
  });

  it('validates new products and rejects duplicate SKUs', async () => {
    const a = api();
    await expect(a.createProduct({ ...valid, sku: 'bad sku' })).rejects.toMatchObject({ status: 400 });
    await expect(a.createProduct({ ...valid, price_cents: 9.5 })).rejects.toMatchObject({ status: 400 });
    await expect(a.createProduct({ ...valid, stock: -1 })).rejects.toMatchObject({ status: 400 });
    const p = await a.createProduct(valid);
    expect(p).toMatchObject({ id: 25, active: 1, sku: 'NEW-1' });
    await expect(a.createProduct(valid)).rejects.toMatchObject({ status: 409 });
    expect((await a.categories()).find((c) => c.category === 'Home')?.products).toBe(7);
  });

  it('updates and archives products', async () => {
    const a = api();
    await expect(a.updateProduct(1, { sku: 'HOM-1007' })).rejects.toMatchObject({ status: 409 });
    await expect(a.updateProduct(999, { stock: 1 })).rejects.toMatchObject({ status: 404 });
    expect((await a.updateProduct(1, { stock: 7 })).stock).toBe(7);
    await a.updateProduct(1, { active: false });
    expect((await a.listProducts({ pageSize: 100 })).items.some((p) => p.id === 1)).toBe(false);
  });

  it('follows the order state machine and releases stock on cancel/refund', async () => {
    const a = api();
    const paid = (await a.listOrders({ status: 'paid', pageSize: 100 })).items[0]!;
    await expect(a.changeOrderStatus(paid.id, 'delivered')).rejects.toMatchObject({ status: 409, details: { allowed: TRANSITIONS.paid } });

    const line = paid.items[0]!;
    const stockBefore = (await a.listProducts({ pageSize: 100 })).items.find((p) => p.id === line.productId)?.stock ?? 0;
    const refunded = await a.changeOrderStatus(paid.id, 'refunded');
    expect(refunded.status).toBe('refunded');
    expect(refunded.history.at(-1)).toMatchObject({ from: 'paid', to: 'refunded', actor: 'admin' });
    const stockAfter = (await a.listProducts({ pageSize: 100 })).items.find((p) => p.id === line.productId)?.stock ?? 0;
    expect(stockAfter).toBeGreaterThanOrEqual(stockBefore + line.quantity);
    await expect(a.changeOrderStatus(paid.id, 'paid')).rejects.toMatchObject({ status: 409 });
  });

  it('counts only paid, shipped and delivered orders in the sales report', async () => {
    const a = api();
    const r = await a.salesReport('2026-11-02', '2026-12-01');
    const all = (await a.listOrders({ pageSize: 100 })).items.concat((await a.listOrders({ page: 2, pageSize: 100 })).items);
    const counted = all.filter((o) => ['paid', 'shipped', 'delivered'].includes(o.status) && o.created_at.slice(0, 10) >= '2026-11-02' && o.created_at.slice(0, 10) <= '2026-12-01');
    expect(r.orders).toBe(counted.length);
    expect(r.revenueCents).toBe(counted.reduce((s, o) => s + o.total_cents, 0));
    expect(r.daily.reduce((s, d) => s + d.revenueCents, 0)).toBe(r.revenueCents);
    expect(r.topProducts.length).toBeLessThanOrEqual(5);
    expect(r.lowStock.every((p) => p.stock <= 5)).toBe(true);
    await expect(a.salesReport('2026-12-02', '2026-12-01')).rejects.toMatchObject({ status: 400 });
    await expect(a.salesReport('yesterday', '2026-12-01')).rejects.toMatchObject({ status: 400 });
  });

  it('keeps changes between visits when storage is available', async () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    await createDemoApi({ storage, latency: 0, now: () => NOW }).createProduct(valid);
    const again = createDemoApi({ storage, latency: 0, now: () => NOW });
    expect((await again.listProducts({ q: 'NEW-1' })).total).toBe(1);
  });
});
