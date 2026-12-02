// Types mirror the ShopFlow API responses (see github.com/mmariagevorgyann/shopflow).
// Money is always integer cents, exactly as the API sends it.

export type Role = 'customer' | 'admin';

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface Session {
  token: string;
  user: User;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  stock: number;
  active: 0 | 1;
  created_at: string;
}

export type ProductInput = Pick<Product, 'sku' | 'name' | 'description' | 'category' | 'price_cents' | 'stock'> & {
  active?: boolean;
};

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'name';

export interface ProductQuery {
  q?: string;
  category?: string;
  sort?: ProductSort;
  inStock?: boolean;
  page?: number;
  pageSize?: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Category {
  category: string;
  products: number;
}

export const ORDER_STATUSES = ['pending_payment', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Same rules as the ShopFlow backend: any other change is rejected with 409. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['shipped', 'refunded'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

export interface OrderItem {
  productId: number;
  name: string;
  unitPriceCents: number;
  quantity: number;
}

export interface OrderEvent {
  from: OrderStatus | null;
  to: OrderStatus;
  actor: string;
  at: string;
}

export interface Order {
  id: number;
  user_id: number;
  status: OrderStatus;
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  discount_code: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  history: OrderEvent[];
}

export interface OrderQuery {
  status?: OrderStatus;
  page?: number;
  pageSize?: number;
}

export interface SalesReport {
  from: string;
  to: string;
  orders: number;
  revenueCents: number;
  discountsCents: number;
  averageOrderCents: number;
  topProducts: { productId: number; name: string; unitsSold: number; grossCents: number }[];
  daily: { day: string; orders: number; revenueCents: number }[];
  statusBreakdown: { status: OrderStatus; orders: number }[];
  lowStock: { id: number; sku: string; name: string; stock: number }[];
}

/** Everything the UI needs from a backend. Implemented by the HTTP client and the in-browser demo API. */
export interface Api {
  login(email: string, password: string): Promise<Session>;
  listProducts(query: ProductQuery): Promise<Page<Product>>;
  categories(): Promise<Category[]>;
  createProduct(input: ProductInput): Promise<Product>;
  updateProduct(id: number, input: Partial<ProductInput>): Promise<Product>;
  listOrders(query: OrderQuery): Promise<Page<Order>>;
  changeOrderStatus(id: number, status: OrderStatus): Promise<Order>;
  salesReport(from: string, to: string): Promise<SalesReport>;
}

/** Error with the HTTP status and message from the API's JSON error body. */
export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}
