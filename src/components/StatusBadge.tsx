import type { OrderStatus } from '../api/types';
import { STATUS_LABEL } from '../lib/format';

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABEL[status]}</span>;
}
