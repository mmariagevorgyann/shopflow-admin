interface Props {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  label: string;
}

export function Pagination({ page, totalPages, total, pageSize, onChange, label }: Props) {
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <nav className="pagination" aria-label={`${label} pages`}>
      <span className="muted">
        {first}–{last} of {total}
      </span>
      <div className="pagination-buttons">
        <button className="btn ghost small" onClick={() => onChange(page - 1)} disabled={page <= 1}>
          ← Previous
        </button>
        <span aria-current="page">
          Page {page} of {totalPages}
        </span>
        <button className="btn ghost small" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
          Next →
        </button>
      </div>
    </nav>
  );
}
