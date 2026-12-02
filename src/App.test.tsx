import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { createQueryClient } from './App';
import { createDemoApi, DEMO_LOGIN } from './api/demo';

function setup(path = '/') {
  location.hash = `#${path}`;
  const api = createDemoApi({ storage: null, latency: 0 });
  const user = userEvent.setup();
  render(<App api={api} queryClient={createQueryClient()} />);
  return { user, api };
}

async function signIn(user: ReturnType<typeof userEvent.setup>, password: string = DEMO_LOGIN.password) {
  await user.type(screen.getByLabelText('Email'), DEMO_LOGIN.email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('ShopFlow Admin', () => {
  it('sends signed-out visitors to the login page and back where they were going', async () => {
    const { user } = setup('/orders');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    await signIn(user);
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
  });

  it('shows the API error for a wrong password', async () => {
    const { user } = setup();
    await signIn(user, 'nope');
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
  });

  it('shows sales figures on the dashboard', async () => {
    const { user } = setup();
    await signIn(user);
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    const kpis = await screen.findByRole('region', { name: 'Key numbers' });
    expect(within(kpis).getByText('Revenue')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Daily revenue/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Last 7 days' }));
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('searches products as you type', async () => {
    const { user } = setup('/products');
    await signIn(user);
    expect(await screen.findByText('24 active products')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search products' }), 'lamp');
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2)); // header + Desk Lamp
    expect(screen.getByText('Desk Lamp')).toBeInTheDocument();
  });

  it('adds a product with validation and server errors shown in the form', async () => {
    const { user } = setup('/products');
    await signIn(user);
    await user.click(await screen.findByRole('button', { name: '+ Add product' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add product' });
    await user.click(within(dialog).getByRole('button', { name: 'Add product' }));
    expect(within(dialog).getByText(/capital letters, digits or dashes/)).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('SKU'), 'hom-1007'); // typed lowercase, uppercased; already exists
    await user.type(within(dialog).getByLabelText('Category'), 'Home');
    await user.type(within(dialog).getByLabelText('Name'), 'Oak Tray');
    await user.type(within(dialog).getByLabelText('Price (USD)'), '24.50');
    await user.clear(within(dialog).getByLabelText('Stock'));
    await user.type(within(dialog).getByLabelText('Stock'), '12');
    await user.click(within(dialog).getByRole('button', { name: 'Add product' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already exists');

    await user.clear(within(dialog).getByLabelText('SKU'));
    await user.type(within(dialog).getByLabelText('SKU'), 'HOM-2001');
    await user.click(within(dialog).getByRole('button', { name: 'Add product' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Added Oak Tray.');
    expect(screen.getByText('Oak Tray')).toBeInTheDocument();
    expect(screen.getByText('$24.50')).toBeInTheDocument();
  });

  it('archives a product after confirmation', async () => {
    const { user } = setup('/products');
    await signIn(user);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(await screen.findByRole('button', { name: 'Archive Throw Blanket' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Archived Throw Blanket.');
    expect(await screen.findByText('23 active products')).toBeInTheDocument();
  });

  it('moves an order through allowed statuses only', async () => {
    const { user } = setup('/orders?status=paid');
    await signIn(user);
    const first = (await screen.findAllByRole('button', { name: /^#\d+$/ }))[0]!;
    await user.click(first);
    const drawer = await screen.findByRole('dialog', { name: `Order ${first.textContent}` });
    expect(within(drawer).queryByRole('button', { name: 'Mark as delivered' })).not.toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Mark as shipped' }));
    expect(await within(drawer).findByRole('button', { name: 'Mark as delivered' })).toBeInTheDocument();
    expect(within(drawer).getAllByText('Shipped').length).toBeGreaterThan(0);
  });

  it('signs out', async () => {
    const { user } = setup();
    await signIn(user);
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });
});

describe('RevenueChart', () => {
  it('handles a period with no sales', async () => {
    const { RevenueChart } = await import('./components/RevenueChart');
    const spy = vi.spyOn(console, 'error');
    render(<RevenueChart daily={[]} from="2026-11-01" to="2026-11-07" />);
    expect(screen.getByText('No sales in this period yet.')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});
