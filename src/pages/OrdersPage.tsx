import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import { ORDER_STATUSES, TRANSITIONS, type Order, type OrderStatus } from '../api/types';
import { ErrorBox, Skeleton } from '../components/Feedback';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { StatusBadge } from '../components/StatusBadge';
import { ACTION_LABEL, STATUS_LABEL, dateTime, money } from '../lib/format';

const PAGE_SIZE = 12;

const itemCount = (o: Order) => {
  const n = o.items.reduce((sum, it) => sum + it.quantity, 0);
  return `${n} item${n === 1 ? '' : 's'}`;
};

export function OrdersPage() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as OrderStatus | null) ?? undefined;
  const page = Number(params.get('page') ?? 1) || 1;
  const [open, setOpen] = useState<Order | null>(null);

  const orders = useQuery({
    queryKey: ['orders', { status, page }],
    queryFn: () => api.listOrders({ status, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const setFilter = (next: { status?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (next.status) p.set('status', next.status);
    if (next.page && next.page > 1) p.set('page', String(next.page));
    setParams(p, { replace: true });
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Orders</h1>
          <p className="muted">{orders.data ? `${orders.data.total} ${status ? STATUS_LABEL[status].toLowerCase() : ''} orders` : ' '}</p>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Filter by status">
        <button role="tab" aria-selected={!status} onClick={() => setFilter({})}>
          All
        </button>
        {ORDER_STATUSES.map((s) => (
          <button key={s} role="tab" aria-selected={status === s} onClick={() => setFilter({ status: s })}>
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      {orders.isError && <ErrorBox error={orders.error} onRetry={() => orders.refetch()} />}
      {orders.isPending ? (
        <Skeleton rows={8} />
      ) : orders.data && orders.data.items.length === 0 ? (
        <div className="empty">No orders with this status.</div>
      ) : orders.data ? (
        <div className={`table-wrap${orders.isPlaceholderData ? ' fading' : ''}`}>
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Placed</th>
                <th>Items</th>
                <th>Status</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.data.items.map((o) => (
                <tr key={o.id} className="clickable" onClick={() => setOpen(o)}>
                  <td>
                    <button className="link-btn" onClick={(e) => { e.stopPropagation(); setOpen(o); }}>
                      #{o.id}
                    </button>
                  </td>
                  <td>{dateTime(o.created_at)}</td>
                  <td className="muted">{itemCount(o)}</td>
                  <td>
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="num">{money(o.total_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination {...orders.data} label="Orders" onChange={(n) => setFilter({ status, page: n })} />
        </div>
      ) : null}

      {open && <OrderDrawer key={open.id} order={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function OrderDrawer({ order: initial, onClose }: { order: Order; onClose: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  // The drawer keeps its own copy, so it stays open even if the order moves out of the filtered list.
  const [order, setOrder] = useState(initial);
  const change = useMutation({
    mutationFn: (to: OrderStatus) => api.changeOrderStatus(order.id, to),
    onSuccess: (updated) => {
      setOrder(updated);
      // Orders, stock and sales figures can all change, so refresh them.
      return Promise.all(['orders', 'products', 'report'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
    },
  });
  const next = TRANSITIONS[order.status];

  return (
    <Modal title={`Order #${order.id}`} onClose={onClose} variant="drawer">
      <div className="drawer-section row-between">
        <StatusBadge status={order.status} />
        <span className="muted">Placed {dateTime(order.created_at)}</span>
      </div>

      <section className="drawer-section">
        <h3>Items</h3>
        <ul className="plain">
          {order.items.map((it) => (
            <li key={it.productId} className="row-between">
              <span>
                {it.quantity} × {it.name}
              </span>
              <span>{money(it.unitPriceCents * it.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="totals">
          <dt>Subtotal</dt>
          <dd>{money(order.subtotal_cents)}</dd>
          {order.discount_cents > 0 && (
            <>
              <dt>Discount {order.discount_code && <span className="mono">({order.discount_code})</span>}</dt>
              <dd>−{money(order.discount_cents)}</dd>
            </>
          )}
          <dt>
            <b>Total</b>
          </dt>
          <dd>
            <b>{money(order.total_cents)}</b>
          </dd>
        </dl>
      </section>

      <section className="drawer-section">
        <h3>Actions</h3>
        {next.length === 0 ? (
          <p className="muted">This order is {STATUS_LABEL[order.status].toLowerCase()}. No further changes are possible.</p>
        ) : (
          <div className="action-row">
            {next.map((to) => (
              <button
                key={to}
                className={`btn small${to === 'cancelled' || to === 'refunded' ? ' danger-solid' : ''}`}
                disabled={change.isPending}
                onClick={() => change.mutate(to)}
              >
                {change.isPending && change.variables === to ? 'Updating…' : ACTION_LABEL[to]}
              </button>
            ))}
          </div>
        )}
        {(next.includes('cancelled') || next.includes('refunded')) && <p className="hint">Cancelling or refunding puts the items back in stock.</p>}
        {change.isError && <ErrorBox error={change.error} />}
      </section>

      <section className="drawer-section">
        <h3>History</h3>
        <ol className="timeline">
          {[...order.history].reverse().map((e, i) => (
            <li key={i}>
              <b>{STATUS_LABEL[e.to]}</b>
              <span className="muted">
                {dateTime(e.at)} · by {e.actor}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </Modal>
  );
}
