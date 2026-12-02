import { describe, expect, it } from 'vitest';
import { centsToInput, lastNDays, money, parseMoney } from './format';
import { validate } from '../pages/ProductForm';

describe('money helpers', () => {
  it('formats cents as dollars', () => {
    expect(money(4900)).toBe('$49.00');
    expect(money(123456)).toBe('$1,234.56');
    expect(centsToInput(1999)).toBe('19.99');
  });

  it.each([
    ['49', 4900], ['49.9', 4990], ['49.99', 4999], ['$1,299.50', 129950], ['0', 0], [' 7 ', 700],
  ])('parses %s as %i cents', (input, cents) => expect(parseMoney(input)).toBe(cents));

  it.each(['', 'abc', '1.999', '-5', '1e3', '12.'])('rejects %j', (input) => expect(parseMoney(input)).toBeNull());

  it('builds an inclusive date range', () => {
    expect(lastNDays(7, new Date('2026-12-01T10:00:00Z'))).toEqual({ from: '2026-11-25', to: '2026-12-01' });
  });
});

describe('product form validation', () => {
  const ok = { sku: 'CLO-1', name: 'Shirt', category: 'Clothing', price: '49.00', stock: '3' };
  it('accepts valid input', () => expect(validate(ok)).toEqual({}));
  it('explains each problem', () => {
    const errors = validate({ sku: 'clo 1', name: 'S', category: '', price: '4.999', stock: '-1' });
    expect(Object.keys(errors).sort()).toEqual(['category', 'name', 'price', 'sku', 'stock']);
  });
});
