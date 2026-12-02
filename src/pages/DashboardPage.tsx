import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/context';
import { ErrorBox, Skeleton } from '../components/Feedback';
import { RevenueChart } from '../components/RevenueChart';
import { StatusBadge } from '../components/StatusBadge';
import { lastNDays, money } from '../lib/format';

const RANGES = [7, 30, 60] as const;

export function DashboardPage() {
  const api = useApi();
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const { from, to } = lastNDays(days);
  const report = useQuery({ queryKey: ['report', from, to], queryFn: () => api.salesReport(from, to), placeholderData: (prev) => prev });

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Sales from paid, shipped and delivered orders.</p>
        </div>
        <div className="segmented" role="group" aria-label="Date range">
          {RANGES.map((n) => (
            <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>
              Last {n} days
            </button>
          ))}
        </div>
      </header>

      {report.isError && <ErrorBox error={report.error} onRetry={() => report.refetch()} />}
      {report.isPending && <Skeleton rows={6} />}
      {report.data && (
        <div className={report.isFetching ? 'fading' : undefined}>
          <section className="kpis" aria-label="Key numbers">
            <Kpi label="Revenue" value={money(report.data.revenueCents)} />
            <Kpi label="Orders" value={String(report.data.orders)} />
            <Kpi label="Average order" value={money(report.data.averageOrderCents)} />
            <Kpi label="Discounts given" value={money(report.data.discountsCents)} />
          </section>

          <section className="card">
            <h2>Revenue per day</h2>
            <RevenueChart daily={report.data.daily} from={from} to={to} />
          </section>

          <div className="grid-3">
            <section className="card">
              <h2>Top products</h2>
              {report.data.topProducts.length === 0 ? (
                <p className="muted">No sales in this period.</p>
              ) : (
                <ol className="rank">
                  {report.data.topProducts.map((p) => (
                    <li key={p.productId}>
                      <span>{p.name}</span>
                      <span className="muted">
                        {p.unitsSold} sold · {money(p.grossCents)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section className="card">
              <h2>Orders by status</h2>
              <ul className="plain">
                {report.data.statusBreakdown.map((s) => (
                  <li key={s.status} className="row-between">
                    <Link to={`/orders?status=${s.status}`}>
                      <StatusBadge status={s.status} />
                    </Link>
                    <b>{s.orders}</b>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card">
              <h2>Low stock</h2>
              {report.data.lowStock.length === 0 ? (
                <p className="muted">Everything is well stocked.</p>
              ) : (
                <ul className="plain">
                  {report.data.lowStock.map((p) => (
                    <li key={p.id} className="row-between">
                      <span>{p.name}</span>
                      <span className={p.stock === 0 ? 'stock out' : 'stock low'}>{p.stock === 0 ? 'Sold out' : `${p.stock} left`}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="kpi">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}
