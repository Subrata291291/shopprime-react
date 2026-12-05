# ShopPrime — Zyraluxe Storefront

Customer-facing storefront for **Zyraluxe**, built with React, TypeScript, and Vite. Product, cart, checkout, account, wishlist, and order-tracking data come from the existing WordPress/WooCommerce backend. Prices are displayed in **INR (₹)**.

## Stack

- React 19 + TypeScript
- Vite 8
- React Router 7
- Axios
- Bootstrap 5 + Bootstrap Icons
- Swiper
- React Toastify
- Vitest + Testing Library (tests)

## Requirements

- Node.js 20.19+ or 22.12+ (developed on Node 24)
- npm

## Getting started

```bash
npm install
cp .env.example .env   # Windows: copy .env.example .env
npm run dev
```

The dev server proxies Store API requests through `/zyra-api` to
`https://zyraluxe.in/wp-json/wc/store/v1`.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_WP_URL` | Yes | WordPress site URL used for `zyra/v1` and legacy WP REST endpoints. Defaults to `https://zyraluxe.in` when unset. |
| `VITE_ENABLE_MOCK` | No | Set to `true` to opt into local mock data. Only honored by Vite dev builds (`import.meta.env.DEV`). |

Do **not** put WooCommerce consumer keys, secrets, JWT signing keys, or Razorpay secrets in this frontend. The public Store API needs no credentials, and all privileged work is handled by the WordPress backend.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server. |
| `npm run build` | Type-check with `tsc -b` and build production assets into `dist/`. |
| `npm run typecheck` | Type-check only. |
| `npm run lint` | Run Oxlint. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run preview` | Preview the production build locally. |

## Data integration

- **Products / categories** — WooCommerce Store API (`/wp-json/wc/store/v1`), requested through the `/zyra-api` proxy. Store API prices are minor-unit integers and are converted using `currency_minor_unit`.
- **Auth, orders, wishlist, addresses, payments, Razorpay** — `zyra/v1` on `VITE_WP_URL`.
- **Payments** — Razorpay order creation and verification happen server-side through `zyra/v1`.

RewsAPI is intentionally not wired up. WooCommerce + `zyra/v1` remain the source of truth.

## Mock mode

Mock mode is opt-in and development-only:

```bash
# .env
VITE_ENABLE_MOCK=true
```

`isMockMode()` returns true only when the app is running under `import.meta.env.DEV` **and** the flag is `true`. Production builds always call the live Store API and `zyra/v1`. Missing backend configuration results in empty states or explicit errors rather than fabricated data.

## Tests

The suite covers the cart reducer, currency formatting, WooCommerce product mapping, checkout order payloads, and the auth lifecycle.

```bash
npm test
```

## Project structure

```
src/
  components/   Shared UI, product, and shop components
  context/      Auth, cart, and wishlist providers
  data/         Mock/dev data (never used in production)
  hooks/        Reusable hooks
  layouts/      Page layouts
  pages/        Route screens
  routes/       Route definitions
  services/     Store API, zyra/v1, and payload builders
  test/         Vitest setup
  types/        Shared TypeScript types
  utils/        Currency and formatting helpers
```

## Deployment

1. Run `npm run build`.
2. Deploy the contents of `dist/` to the static host.
3. Configure an SPA fallback so unknown paths serve `index.html`.
4. Proxy `/zyra-api/*` to `https://zyraluxe.in/wp-json/wc/store/v1/*` (the same rewrite used by the Vite dev proxy). The built app calls `/zyra-api` at runtime.
5. Ensure `https://zyraluxe.in` CORS permits the production storefront origin for `wp-json` and `zyra/v1` requests.
6. Set `VITE_WP_URL` at build time to the correct WordPress origin.

Example Netlify redirect:

```
/zyra-api/*  https://zyraluxe.in/wp-json/wc/store/v1/:splat  200
/*           /index.html                                      200
```
