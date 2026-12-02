import { useEffect, useMemo, useRef, useState } from 'react';
import type { SalesReport } from '../api/types';
import { money, moneyShort, shortDay } from '../lib/format';

interface Props {
  daily: SalesReport['daily'];
  from: string;
  to: string;
}

/** Daily revenue bar chart in plain SVG (no chart library). Days without sales are shown as empty slots. */
export function RevenueChart({ daily, from, to }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the real container width, so text stays the same size on any screen.
  const box = useRef<HTMLElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => entry && setW(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const days = useMemo(() => {
    const byDay = new Map(daily.map((d) => [d.day, d]));
    const out: { day: string; revenueCents: number; orders: number }[] = [];
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      out.push({ day: key, revenueCents: byDay.get(key)?.revenueCents ?? 0, orders: byDay.get(key)?.orders ?? 0 });
    }
    return out;
  }, [daily, from, to]);

  const max = Math.max(1, ...days.map((d) => d.revenueCents));
  const H = 240, padL = 52, padB = 26, padT = 10;
  const slot = (W - padL) / Math.max(1, days.length);
  const bar = Math.max(2, slot * 0.7);
  const y = (cents: number) => padT + (H - padT - padB) * (1 - cents / max);
  const ticks = [...new Set([0, 0.5, 1].map((f) => Math.round(max * f)))];
  const empty = days.every((d) => d.revenueCents === 0);
  const labelEvery = Math.ceil(days.length / Math.max(2, Math.floor((W - padL) / 70)));
  const active = hover === null ? null : days[hover];

  return (
    <figure className="chart" ref={box}>
      <div className="chart-readout" aria-live="polite">
        {empty ? (
          <span className="muted">No sales in this period yet.</span>
        ) : active ? (
          <>
            <b>{money(active.revenueCents)}</b> on {shortDay(active.day)} · {active.orders} order{active.orders === 1 ? '' : 's'}
          </>
        ) : (
          <span className="muted">Hover a bar to see the day's revenue</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily revenue from ${shortDay(from)} to ${shortDay(to)}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="chart-axis">
              {moneyShort(t)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = padL + i * slot + (slot - bar) / 2;
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={-1}>
              <rect x={padL + i * slot} y={padT} width={slot} height={H - padT - padB} fill="transparent" />
              <rect x={x} y={y(d.revenueCents)} width={bar} height={Math.max(0, H - padB - y(d.revenueCents))} rx={2} className={`chart-bar${hover === i ? ' active' : ''}`} />
              {i % labelEvery === 0 && (
                <text x={x + bar / 2} y={H - 8} textAnchor="middle" className="chart-axis">
                  {shortDay(d.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
