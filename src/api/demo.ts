import {
  ApiError, TRANSITIONS,
  type Api, type Order, type OrderStatus, type Page, type Product, type ProductInput, type ProductSort, type SalesReport,
} from './types';

/**
 * An in-browser stand-in for the ShopFlow API, so the live demo works without a server.
 * It enforces the same rules as the backend: validation, unique SKUs, the order state machine,
 * stock release on cancel/refund, and sales counted only for paid/shipped/delivered orders.
 */

export const DEMO_LOGIN = { email: 'admin@shopflow.dev', password: 'demo1234' } as const;

interface State {
  products: Product[];
  orders: Order[];
  nextProductId: number;
}

const COUNTED: ReadonlySet<OrderStatus> = new Set(['paid', 'shipped', 'delivered']);
const RELEASES_STOCK: ReadonlySet<OrderStatus> = new Set(['cancelled', 'refunded']);
const SKU = /^[A-Z0-9-]+$/;

const CATALOG: [string, string, number, number][] = [
  // [name, category, price in cents, stock]
  ['Linen Shirt', 'Clothing', 4900, 34], ['Merino Sweater', 'Clothing', 8900, 12], ['Canvas Tote', 'Accessories', 2400, 60],
  ['Leather Wallet', 'Accessories', 5500, 4], ['Wool Beanie', 'Accessories', 2200, 0], ['Denim Jacket', 'Clothing', 11900, 9],
  ['Ceramic Mug', 'Home', 1800, 80], ['Pour-Over Kettle', 'Home', 6400, 3], ['Linen Napkins (4)', 'Home', 2800, 41],
  ['Desk Lamp', 'Home', 7900, 15], ['Running Socks (3)', 'Sport', 1500, 120], ['Yoga Mat', 'Sport', 4200, 22],
  ['Water Bottle', 'Sport', 2600, 5], ['Trail Cap', 'Sport', 2900, 38], ['Notebook A5', 'Stationery', 1200, 200],
  ['Fountain Pen', 'Stationery', 6900, 7], ['Desk Organizer', 'Stationery', 3400, 2], ['Chino Trousers', 'Clothing', 6900, 27],
  ['Scented Candle', 'Home', 2100, 64], ['Sunglasses', 'Accessories', 8400, 11], ['Gym Towel', 'Sport', 1900, 1],
  ['Weekly Planner', 'Stationery', 1600, 95], ['Rain Jacket', 'Clothing', 13900, 6], ['Throw Blanket', 'Home', 5900, 18],
];

/** Small deterministic random generator, so every visitor sees the same demo data. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedState(now = new Date()): State {
  const r = rng(42);
  const day = 86_400_000;
  const products: Product[] = CATALOG.map(([name, category, price, stock], i) => ({
    id: i + 1,
    sku: `${category.slice(0, 3).toUpperCase()}-${String(1001 + i)}`,
    name, description: `${name} from the ShopFlow demo catalog.`, category,
    price_cents: price, stock, active: 1,
    created_at: new Date(now.getTime() - (90 - i) * day).toISOString(),
  }));

  const orders: Order[] = [];
  for (let id = 1; id <= 140; id++) {
    // Newer orders are more likely, so the chart trends up a little.
    const ageDays = Math.floor(Math.pow(r(), 1.4) * 60);
    const created = new Date(now.getTime() - ageDays * day - Math.floor(r() * day));
    const lines = 1 + Math.floor(r() * 3);
    const picked = new Map<number, Order['items'][number]>();
    for (let n = 0; n < lines; n++) {
      const p = products[Math.floor(r() * products.length)]!;
      const qty = 1 + Math.floor(r() * 2);
      const line = picked.get(p.id);
      if (line) line.quantity += qty;
      else picked.set(p.id, { productId: p.id, name: p.name, unitPriceCents: p.price_cents, quantity: qty });
    }
    const items = [...picked.values()];
    const subtotal = items.reduce((s, it) => s + it.unitPriceCents * it.quantity, 0);
    const discount = r() < 0.2 ? Math.round(subtotal * 0.1) : 0;
    // Older orders are further along the fulfilment path.
    const roll = r();
    const status: OrderStatus =
      ageDays < 1 && roll < 0.5 ? 'pending_payment'
        : roll < 0.06 ? 'cancelled'
          : roll < 0.09 ? 'refunded'
            : ageDays < 3 ? 'paid'
              : ageDays < 8 ? 'shipped'
                : 'delivered';
    orders.push({
      id, user_id: 1 + Math.floor(r() * 50), status,
      subtotal_cents: subtotal, discount_cents: discount, total_cents: subtotal - discount,
      discount_code: discount ? 'WELCOME10' : null,
      created_at: created.toISOString(), updated_at: created.toISOString(),
      items, history: historyFor(status, created),
    });
  }
  return { products, orders, nextProductId: products.length + 1 };
}

function historyFor(status: OrderStatus, created: Date): Order['history'] {
  const path: Record<OrderStatus, OrderStatus[]> = {
    pending_payment: [], paid: ['paid'], shipped: ['paid', 'shipped'], delivered: ['paid', 'shipped', 'delivered'],
    cancelled: ['cancelled'], refunded: ['paid', 'refunded'],
  };
  const events: Order['history'] = [{ from: null, to: 'pending_payment', actor: 'customer', at: created.toISOString() }];
  let prev: OrderStatus = 'pending_payment';
  path[status].forEach((to, i) => {
    events.push({ from: prev, to, actor: to === 'paid' ? 'payment-webhook' : 'admin', at: new Date(created.getTime() + (i + 1) * 3_600_000 * 20).toISOString() });
    prev = to;
  });
  return events;
}

function validateProduct(input: Partial<ProductInput>, partial: boolean) {
  const fail = (msg: string) => { throw new ApiError(400, msg); };
  const has = (k: keyof ProductInput) => input[k] !== undefined;
  if (!partial || has('sku')) {
    if (typeof input.sku !== 'string' || input.sku.length < 2 || input.sku.length > 40 || !SKU.test(input.sku))
      fail('sku must be 2-40 characters: capital letters, digits or -');
  }
  if (!partial || has('name')) {
    if (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.length > 120) fail('name must be 2-120 characters');
  }
  if (!partial || has('category')) {
    if (typeof input.category !== 'string' || input.category.trim().length < 2 || input.category.length > 40) fail('category must be 2-40 characters');
  }
  if (!partial || has('price_cents')) {
    if (!Number.isInteger(input.price_cents) || input.price_cents! < 0 || input.price_cents! > 10_000_000) fail('price_cents must be a whole number from 0 to 10000000');
  }
  if (!partial || has('stock')) {
    if (!Number.isInteger(input.stock) || input.stock! < 0 || input.stock! > 1_000_000) fail('stock must be a whole number from 0 to 1000000');
  }
  if (has('description') && (typeof input.description !== 'string' || input.description.length > 2000)) fail('description must be at most 2000 characters');
}

const SORTS: Record<ProductSort, (a: Product, b: Product) => number> = {
  newest: (a, b) => b.id - a.id,
  price_asc: (a, b) => a.price_cents - b.price_cents || a.id - b.id,
  price_desc: (a, b) => b.price_cents - a.price_cents || b.id - a.id,
  name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id - b.id,
};

function paginate<T>(all: T[], page = 1, pageSize = 20): Page<T> {
  if (!Number.isInteger(page) || page < 1) throw new ApiError(400, 'page must be a positive integer');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new ApiError(400, 'pageSize must be 1-100');
  return { items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: all.length, totalPages: Math.ceil(all.length / pageSize) };
}

const clone = <T>(v: T): T => structuredClone(v);

export interface DemoOptions {
  /** Where to keep changes between visits. Pass null to keep everything in memory (tests). */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** Simulated network delay in ms, so loading states are visible. */
  latency?: number;
  now?: () => Date;
}

export function createDemoApi({ storage = globalThis.localStorage ?? null, latency = 250, now = () => new Date() }: DemoOptions = {}): Api {
  const KEY = 'shopflow-admin-demo-v1';
  let state: State;
  try {
    const saved = storage?.getItem(KEY);
    state = saved ? (JSON.parse(saved) as State) : seedState(now());
  } catch {
    state = seedState(now());
  }
  const save = () => { try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked: keep in memory */ } };
  const wait = () => (latency > 0 ? new Promise((r) => setTimeout(r, latency)) : Promise.resolve());

  async function run<T>(fn: () => T): Promise<T> {
    await wait();
    return clone(fn());
  }

  return {
    login: (email, password) => run(() => {
      if (email.trim().toLowerCase() !== DEMO_LOGIN.email || password !== DEMO_LOGIN.password) throw new ApiError(401, 'Wrong email or password');
      return { token: 'demo-token', user: { id: 1, email: DEMO_LOGIN.email, name: 'Demo Admin', role: 'admin' as const } };
    }),

    listProducts: ({ q, category, sort = 'newest', inStock, page, pageSize }) => run(() => {
      if (!SORTS[sort]) throw new ApiError(400, 'Unknown sort');
      const needle = q?.trim().toLowerCase();
      const items = state.products
        .filter((p) => p.active === 1)
        .filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.description.toLowerCase().includes(needle) || p.sku === q!.trim())
        .filter((p) => !category || p.category === category)
        .filter((p) => !inStock || p.stock > 0)
        .sort(SORTS[sort]);
      return paginate(items, page, pageSize);
    }),

    categories: () => run(() => {
      const counts = new Map<string, number>();
      for (const p of state.products) if (p.active === 1) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
      return [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([category, products]) => ({ category, products }));
    }),

    createProduct: (input) => run(() => {
      validateProduct(input, false);
      if (state.products.some((p) => p.sku === input.sku)) throw new ApiError(409, `A product with SKU ${input.sku} already exists`);
      const product: Product = {
        id: state.nextProductId++, sku: input.sku, name: input.name.trim(), description: input.description ?? '',
        category: input.category.trim(), price_cents: input.price_cents, stock: input.stock,
        active: input.active === false ? 0 : 1, created_at: now().toISOString(),
      };
      state.products.push(product);
      save();
      return product;
    }),

    updateProduct: (id, input) => run(() => {
      const product = state.products.find((p) => p.id === id);
      if (!product) throw new ApiError(404, 'Product not found');
      validateProduct(input, true);
      if (input.sku && state.products.some((p) => p.sku === input.sku && p.id !== id)) throw new ApiError(409, `A product with SKU ${input.sku} already exists`);
      const { active, ...rest } = input;
      Object.assign(product, rest, active === undefined ? {} : { active: active ? 1 : 0 });
      save();
      return product;
    }),

    listOrders: ({ status, page, pageSize }) => run(() => {
      const items = state.orders.filter((o) => !status || o.status === status).sort((a, b) => b.id - a.id);
      return paginate(items, page, pageSize);
    }),

    changeOrderStatus: (id, to) => run(() => {
      const order = state.orders.find((o) => o.id === id);
      if (!order) throw new ApiError(404, 'Order not found');
      if (!TRANSITIONS[order.status].includes(to)) {
        throw new ApiError(409, `Cannot change order from ${order.status} to ${to}`, { allowed: TRANSITIONS[order.status] });
      }
      if (RELEASES_STOCK.has(to)) {
        for (const it of order.items) {
          const p = state.products.find((x) => x.id === it.productId);
          if (p) p.stock += it.quantity;
        }
      }
      const at = now().toISOString();
      order.history.push({ from: order.status, to, actor: 'admin', at });
      order.status = to;
      order.updated_at = at;
      save();
      return order;
    }),

    salesReport: (from, to) => run(() => {
      const iso = /^\d{4}-\d{2}-\d{2}$/;
      if (!iso.test(from) || !iso.test(to)) throw new ApiError(400, 'from and to are required, as YYYY-MM-DD');
      if (from > to) throw new ApiError(400, 'from must be before to');
      const inRange = state.orders.filter((o) => COUNTED.has(o.status) && o.created_at.slice(0, 10) >= from && o.created_at.slice(0, 10) <= to);
      const revenueCents = inRange.reduce((s, o) => s + o.total_cents, 0);

      const byProduct = new Map<number, { productId: number; name: string; unitsSold: number; grossCents: number }>();
      const byDay = new Map<string, { day: string; orders: number; revenueCents: number }>();
      for (const o of inRange) {
        for (const it of o.items) {
          const row = byProduct.get(it.productId) ?? { productId: it.productId, name: it.name, unitsSold: 0, grossCents: 0 };
          row.unitsSold += it.quantity;
          row.grossCents += it.quantity * it.unitPriceCents;
          byProduct.set(it.productId, row);
        }
        const day = o.created_at.slice(0, 10);
        const d = byDay.get(day) ?? { day, orders: 0, revenueCents: 0 };
        d.orders += 1;
        d.revenueCents += o.total_cents;
        byDay.set(day, d);
      }
      const statusCounts = new Map<OrderStatus, number>();
      for (const o of state.orders) {
        const day = o.created_at.slice(0, 10);
        if (day >= from && day <= to) statusCounts.set(o.status, (statusCounts.get(o.status) ?? 0) + 1);
      }
      const report: SalesReport = {
        from, to, orders: inRange.length, revenueCents,
        discountsCents: inRange.reduce((s, o) => s + o.discount_cents, 0),
        averageOrderCents: inRange.length ? Math.round(revenueCents / inRange.length) : 0,
        topProducts: [...byProduct.values()].sort((a, b) => b.unitsSold - a.unitsSold || b.grossCents - a.grossCents).slice(0, 5),
        daily: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)),
        statusBreakdown: [...statusCounts].sort(([a], [b]) => a.localeCompare(b)).map(([status, orders]) => ({ status, orders })),
        lowStock: state.products.filter((p) => p.active === 1 && p.stock <= 5)
          .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name))
          .map(({ id, sku, name, stock }) => ({ id, sku, name, stock })),
      };
      return report;
    }),
  };
}

/** Resets the saved demo data to the original seed. */
export function resetDemoData(storage: Pick<Storage, 'removeItem'> | null = globalThis.localStorage ?? null) {
  storage?.removeItem('shopflow-admin-demo-v1');
}
