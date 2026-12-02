import { Children, cloneElement, isValidElement, useId, useState, type FormEvent, type ReactNode } from 'react';
import type { Product, ProductInput } from '../api/types';
import { centsToInput, parseMoney } from '../lib/format';

interface Props {
  product?: Product;
  categories: string[];
  onSubmit: (input: ProductInput) => Promise<unknown>;
  onCancel: () => void;
}

type Field = 'sku' | 'name' | 'category' | 'price' | 'stock';

/** Checks the form the same way the API does, so most mistakes are caught before a request is sent. */
export function validate(values: Record<Field, string>): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (!/^[A-Z0-9-]{2,40}$/.test(values.sku)) errors.sku = 'Use 2–40 capital letters, digits or dashes, e.g. CLO-1001.';
  if (values.name.trim().length < 2) errors.name = 'Name must be at least 2 characters.';
  if (values.category.trim().length < 2) errors.category = 'Category must be at least 2 characters.';
  const price = parseMoney(values.price);
  if (price === null) errors.price = 'Enter a price like 49 or 49.99.';
  else if (price > 10_000_000) errors.price = 'Price must be at most $100,000.';
  if (!/^\d+$/.test(values.stock.trim()) || Number(values.stock) > 1_000_000) errors.stock = 'Stock must be a whole number (0 or more).';
  return errors;
}

export function ProductForm({ product, categories, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<Record<Field, string> & { description: string }>({
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    category: product?.category ?? '',
    price: product ? centsToInput(product.price_cents) : '',
    stock: product ? String(product.stock) : '0',
    description: product?.description ?? '',
  });
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errors = validate(values);
  const show = (f: Field) => (touched ? errors[f] : undefined);
  const set = (k: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setServerError(null);
    try {
      await onSubmit({
        sku: values.sku, name: values.name.trim(), category: values.category.trim(), description: values.description,
        price_cents: parseMoney(values.price)!, stock: Number(values.stock),
      });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not save the product');
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="form-row">
        <FieldBox label="SKU" error={show('sku')}>
          <input value={values.sku} onChange={(e) => setValues((v) => ({ ...v, sku: e.target.value.toUpperCase() }))} placeholder="CLO-1001" />
        </FieldBox>
        <FieldBox label="Category" error={show('category')}>
          <input value={values.category} onChange={set('category')} list="category-options" placeholder="Clothing" />
          <datalist id="category-options">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </FieldBox>
      </div>
      <FieldBox label="Name" error={show('name')}>
        <input value={values.name} onChange={set('name')} placeholder="Linen Shirt" />
      </FieldBox>
      <div className="form-row">
        <FieldBox label="Price (USD)" error={show('price')}>
          <input value={values.price} onChange={set('price')} inputMode="decimal" placeholder="49.00" />
        </FieldBox>
        <FieldBox label="Stock" error={show('stock')}>
          <input value={values.stock} onChange={set('stock')} inputMode="numeric" />
        </FieldBox>
      </div>
      <FieldBox label="Description">
        <textarea value={values.description} onChange={set('description')} rows={3} maxLength={2000} />
      </FieldBox>
      {serverError && (
        <p className="form-error" role="alert">
          {serverError}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn" disabled={busy}>
          {busy ? 'Saving…' : product ? 'Save changes' : 'Add product'}
        </button>
      </div>
    </form>
  );
}

function FieldBox({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  const id = useId();
  const [control, ...rest] = Children.toArray(children);
  const field = isValidElement<Record<string, unknown>>(control)
    ? cloneElement(control, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-error` : undefined })
    : control;
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {field}
      {rest}
      {error && (
        <small className="field-error" id={`${id}-error`}>
          {error}
        </small>
      )}
    </div>
  );
}
