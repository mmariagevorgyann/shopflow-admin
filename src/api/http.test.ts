import { describe, expect, it, vi } from 'vitest';
import { createHttpApi } from './http';

function fakeFetch(status: number, body?: unknown) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
}

describe('HTTP API client', () => {
  it('sends the bearer token and builds query strings without empty values', async () => {
    const fetchImpl = fakeFetch(200, { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 });
    const api = createHttpApi('/api', { getToken: () => 'abc', fetchImpl });
    await api.listProducts({ q: 'mug', category: undefined, inStock: false, page: 2, pageSize: 10 });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('/api/products?q=mug&page=2&pageSize=10');
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer abc');
  });

  it('sends JSON bodies for writes', async () => {
    const fetchImpl = fakeFetch(200, { id: 3, status: 'shipped' });
    const api = createHttpApi('/api', { getToken: () => null, fetchImpl });
    await api.changeOrderStatus(3, 'shipped');
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('/api/orders/3/status');
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify({ status: 'shipped' }) });
  });

  it('turns error bodies into ApiError with status and details', async () => {
    const api = createHttpApi('/api', { getToken: () => 't', fetchImpl: fakeFetch(409, { error: 'Cannot change order', details: { allowed: [] } }) });
    await expect(api.changeOrderStatus(1, 'paid')).rejects.toMatchObject({ name: 'ApiError', status: 409, message: 'Cannot change order', details: { allowed: [] } });
  });

  it('signs out on 401, except for a failed login', async () => {
    const onUnauthorized = vi.fn();
    const api = createHttpApi('/api', { getToken: () => 'old', onUnauthorized, fetchImpl: fakeFetch(401, { error: 'Token expired' }) });
    await expect(api.categories()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    await expect(api.login('a@b.c', 'x')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('reports network failures clearly', async () => {
    const api = createHttpApi('/api', { getToken: () => null, fetchImpl: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) });
    await expect(api.categories()).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/reach the server/) });
  });
});
