# ShopFlow Admin: React + TypeScript dashboard

[![CI](https://github.com/mmariagevorgyann/shopflow-admin/actions/workflows/ci.yml/badge.svg)](https://github.com/mmariagevorgyann/shopflow-admin/actions/workflows/ci.yml)

**▶ Live demo: https://mmariagevorgyann.github.io/shopflow-admin/** (the demo login is filled in for you)

An admin dashboard for an online store, built with **React 19, TypeScript, React Router and TanStack Query**. It is the front end for my [ShopFlow e-commerce API](https://github.com/mmariagevorgyann/shopflow): store staff use it to watch sales, manage the catalog and move orders through fulfilment.

![Dashboard](docs/dashboard.png)

## Features

- **Dashboard:** revenue, order count, average order and discounts for the last 7, 30 or 60 days; a daily revenue chart drawn in plain SVG (no chart library); top products, orders by status and low-stock alerts.
- **Products:** search as you type (debounced), category filter, 4 sort orders, "in stock only", pagination. Filters are kept in the URL, so a filtered view can be bookmarked.
- **Add, edit and archive products** in an accessible modal form. Validation matches the API rules and runs before sending, prices are typed in dollars and stored as integer cents, and server errors (such as a duplicate SKU) are shown in the form.
- **Orders:** status tabs, pagination and an order drawer with items, totals, discount and a status history timeline.
- **Order workflow:** only the allowed next steps are offered (pending payment → paid → shipped → delivered, or cancelled / refunded). Cancelling or refunding puts the items back in stock, and the dashboard and product list refresh automatically.
- **Auth:** sign-in page, protected routes, return to the page you were going to after signing in, and automatic sign-out when the API rejects an expired token.
- **Good UX details:** loading skeletons, error messages with "Try again", previous data kept on screen while the next page loads, keyboard-accessible dialogs, and a layout that works on phones.

| Products | Order details | Mobile |
|---|---|---|
| ![Products](docs/products.png) | ![Order drawer](docs/order.png) | ![Mobile](docs/mobile.png) |

## How it's built

```
src/
  api/types.ts      Types that mirror the ShopFlow API (money in integer cents)
  api/http.ts       fetch client: bearer token, JSON errors → ApiError, 401 → sign out
  api/demo.ts       In-browser version of the API for the live demo (same rules as the backend)
  api/context.tsx   Auth + API provider; picks the demo or the real API from VITE_API_URL
  pages/            Dashboard, Products (+ form), Orders (+ drawer), Login
  components/       Layout, Modal (<dialog>), Pagination, RevenueChart, StatusBadge
```

- **Server state** lives in TanStack Query: query keys include every filter, mutations invalidate exactly the data they affect, and pagination uses `keepPreviousData` so the table doesn't flash.
- **One `Api` interface, two implementations.** The UI never knows whether it is talking to the real server or the demo, which also makes the components easy to test.
- **No UI library:** hand-written CSS, a native `<dialog>` modal and an SVG chart keep the bundle small (about 100 KB gzipped, including React).

## Run it

```bash
npm install
npm run dev          # http://localhost:5173, using the built-in demo API
npm test             # 38 tests (Vitest + Testing Library)
npm run coverage     # about 90% line coverage
npm run build        # type-check + production build into dist/
```

### Use the real ShopFlow API

Start [ShopFlow](https://github.com/mmariagevorgyann/shopflow) on port 3400 (`npm run seed && npm start`), then:

```bash
VITE_API_URL=/api npm run dev   # the dev server forwards /api to localhost:3400
```

Sign in with the admin account created by ShopFlow's seed script.

## Tests

38 tests cover:
- **Demo API:** filtering, sorting, paging, validation, duplicate SKUs, the order state machine, stock release and sales report maths.
- **HTTP client:** auth header, query strings, error mapping and sign-out on 401.
- **Helpers:** price parsing and form validation.
- **Whole-app tests with Testing Library:** sign-in and redirects, dashboard, search-as-you-type, adding a product (including validation and a server error), archiving, and moving an order through its statuses.

CI runs the type-check, tests and build on every push, then deploys the demo to GitHub Pages.
