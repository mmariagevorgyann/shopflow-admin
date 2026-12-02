import { NavLink, Outlet } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../api/context';
import { resetDemoData } from '../api/demo';

const NAV = [
  { to: '/', label: 'Dashboard', icon: '▦' },
  { to: '/products', label: 'Products', icon: '◫' },
  { to: '/orders', label: 'Orders', icon: '☰' },
];

export function Layout() {
  const { session, signOut, isDemo } = useAuth();
  const queryClient = useQueryClient();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          ShopFlow <span className="brand-sub">Admin</span>
        </div>
        <nav aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <span aria-hidden="true">{n.icon}</span> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="who">
            <b>{session?.user.name}</b>
            <span>{session?.user.email}</span>
          </div>
          <button className="btn ghost small" onClick={() => { queryClient.clear(); signOut(); }}>
            Sign out
          </button>
        </div>
      </aside>
      <div className="main">
        {isDemo && (
          <div className="demo-banner">
            Demo mode: data lives in your browser, so feel free to edit it.{' '}
            <button
              className="link-btn"
              onClick={() => {
                resetDemoData();
                location.reload();
              }}
            >
              Reset demo data
            </button>
          </div>
        )}
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
