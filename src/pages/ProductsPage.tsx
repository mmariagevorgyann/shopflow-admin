import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import type { Product, ProductInput, ProductSort } from '../api/types';
import { ErrorBox, Skeleton } from '../components/Feedback';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { money } from '../lib/format';
import { useDebounced } from '../lib/useDebounced';
import { ProductForm } from './ProductForm';

const PAGE_SIZE = 10;
const SORT_LABELS: Record<ProductSort, string> = { newest: 'Newest', name: 'Name A–Z', price_asc: 'Price: low to high', price_desc: 'Price: high to low' };

export function ProductsPage() {
  const api = useApi();
  const qc = useQueryClient();
  // Filters live in the URL, so a filtered view can be bookmarked or shared.
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1) || 1;
  const category = params.get('category') ?? '';
  const sort = (params.get('sort') as ProductSort | null) ?? 'newest';
  const inStock = params.get('inStock') === 'true';
  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = useDebounced(search.trim());
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) (v ? next.set(k, v) : next.delete(k));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };
  // Put the (debounced) search text in the URL too, and go back to page 1 when it changes.
  useEffect(() => {
    if ((params.get('q') ?? '') !== q) update({ q: q || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const products = useQuery({
    queryKey: ['products', { q, category, sort, inStock, page }],
    queryFn: () => api.listProducts({ q: q || undefined, category: category || undefined, sort, inStock, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api.categories() });

  const invalidate = () => Promise.all(['products', 'categories', 'report'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
  const save = useMutation({
    mutationFn: ({ id, input }: { id?: number; input: Partial<ProductInput> }) => (id ? api.updateProduct(id, input) : api.createProduct(input as ProductInput)),
    onSuccess: async (p, { id, input }) => {
      await invalidate();
      setEditing(null);
      setNotice(input.active === false ? `Archived ${p.name}.` : id ? `Saved ${p.name}.` : `Added ${p.name}.`);
    },
  });

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Products</h1>
          <p className="muted">{products.data ? `${products.data.total} active products` : ' '}</p>
        </div>
        <button className="btn" onClick={() => setEditing('new')}>
          + Add product
        </button>
      </header>

      {notice && (
        <div className="notice" role="status">
          {notice}
          <button className="icon-btn" aria-label="Dismiss" onClick={() => setNotice(null)}>
            ✕
          </button>
        </div>
      )}

      <div className="toolbar">
        <input type="search" className="search" placeholder="Search name, description or exact SKU" aria-label="Search products" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Category" value={category} onChange={(e) => update({ category: e.target.value || null })}>
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c.category} value={c.category}>
              {c.category} ({c.products})
            </option>
          ))}
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => update({ sort: e.target.value === 'newest' ? null : e.target.value })}>
          {Object.entries(SORT_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={inStock} onChange={(e) => update({ inStock: e.target.checked ? 'true' : null })} /> In stock only
        </label>
      </div>

      {products.isError && <ErrorBox error={products.error} onRetry={() => products.refetch()} />}
      {products.isPending ? (
        <Skeleton rows={8} />
      ) : products.data && products.data.items.length === 0 ? (
        <div className="empty">No products match these filters.</div>
      ) : products.data ? (
        <div className={`table-wrap${products.isPlaceholderData ? ' fading' : ''}`}>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Category</th>
                <th className="num">Price</th>
                <th className="num">Stock</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {products.data.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.name}</b>
                  </td>
                  <td className="mono">{p.sku}</td>
                  <td>{p.category}</td>
                  <td className="num">{money(p.price_cents)}</td>
                  <td className="num">
                    <span className={p.stock === 0 ? 'stock out' : p.stock <= 5 ? 'stock low' : 'stock'}>{p.stock === 0 ? 'Sold out' : p.stock}</span>
                  </td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                      Edit
                    </button>
                    <button
                      className="btn ghost small danger"
                      aria-label={`Archive ${p.name}`}
                      onClick={() => {
                        if (confirm(`Archive "${p.name}"? It will be hidden from the store.`)) save.mutate({ id: p.id, input: { active: false } });
                      }}
                    >
                      Archive
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination {...products.data} label="Products" onChange={(n) => update({ page: String(n) })} />
        </div>
      ) : null}
      {save.isError && !editing && <ErrorBox error={save.error} />}

      {editing && (
        <Modal title={editing === 'new' ? 'Add product' : `Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <ProductForm
            product={editing === 'new' ? undefined : editing}
            categories={categories.data?.map((c) => c.category) ?? []}
            onCancel={() => setEditing(null)}
            onSubmit={(input) => save.mutateAsync({ id: editing === 'new' ? undefined : editing.id, input })}
          />
        </Modal>
      )}
    </>
  );
}
