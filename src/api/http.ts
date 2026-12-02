import { ApiError, type Api, type Category, type Order, type Page, type Product, type SalesReport, type Session } from './types';

type Query = Record<string, string | number | boolean | undefined>;

function toSearch(query: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== false) params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

/**
 * Talks to a real ShopFlow server. `getToken` is read on every request so a new login applies at once;
 * `onUnauthorized` lets the app sign the user out when the token expires.
 */
export function createHttpApi(
  baseUrl: string,
  { getToken, onUnauthorized, fetchImpl = fetch }: { getToken: () => string | null; onUnauthorized?: () => void; fetchImpl?: typeof fetch },
): Api {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
    }
    const data = res.status === 204 ? undefined : await res.json().catch(() => undefined);
    if (!res.ok) {
      if (res.status === 401 && path !== '/auth/login') onUnauthorized?.();
      throw new ApiError(res.status, (data as { error?: string } | undefined)?.error ?? `Request failed (${res.status})`, (data as { details?: unknown } | undefined)?.details);
    }
    return data as T;
  }

  return {
    login: (email, password) => request<Session>('POST', '/auth/login', { email, password }),
    listProducts: (q) => request<Page<Product>>('GET', `/products${toSearch({ ...q })}`),
    categories: () => request<Category[]>('GET', '/categories'),
    createProduct: (input) => request<Product>('POST', '/products', input),
    updateProduct: (id, input) => request<Product>('PATCH', `/products/${id}`, input),
    listOrders: (q) => request<Page<Order>>('GET', `/orders${toSearch({ ...q })}`),
    changeOrderStatus: (id, status) => request<Order>('POST', `/orders/${id}/status`, { status }),
    salesReport: (from, to) => request<SalesReport>('GET', `/admin/reports/sales${toSearch({ from, to })}`),
  };
}
