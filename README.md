# Zyra Luxe Storefront

Customer-facing storefront for **Zyra Luxe**, built with React, TypeScript, and Vite. Product, cart, checkout, account, wishlist, and order-tracking data come from the existing WordPress/WooCommerce backend. Prices are displayed in **INR (₹)**.

## Stack

- React 19 + TypeScript
- Vite 7
- React Router 7
- Bootstrap 5 / Bootstrap Icons
- Axios, Swiper, `yet-another-react-lightbox`
- Vitest + Testing Library

## Requirements

- Node.js 20.19+ (or 22.12+)
- npm
- A reachable WordPress/WooCommerce backend

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Set `VITE_WP_URL` in `.env` to your WordPress origin, for example
`https://zyraluxe.in`. The storefront reads WooCommerce Store API data from
`https://zyraluxe.in/wp-json/wc/store/v1`.

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_WP_URL` | Yes | WordPress site URL used for `zyra/v1` and legacy WP REST endpoints. Defaults to `https://zyraluxe.in` when unset. |
| `VITE_API_URL` | No | Overrides the full Store API base URL. Local dev defaults to `/zyra-api` (Vite proxy). Production defaults to `/zyra-api` when unset, so the deployed app must proxy that path to WooCommerce. |
| `VITE_NEWSLETTER_WEBHOOK_URL` | No | Public webhook/form endpoint for newsletter signups. If omitted, the footer form shows a temporary-unavailable message instead of a fake success. |
| `VITE_STORE_ADDRESS` | No | Single-line pickup/store address shown on thank-you page when order is pickup. |

Never put WooCommerce consumer keys/secrets or any private server credential in
`VITE_*` variables. Frontend env values are bundled into browser JavaScript.

## Commands

```bash
npm run dev       # local dev server
npm run lint      # ESLint
npm run test      # Vitest once
npm run typecheck # TypeScript project check
npm run build     # production build (also typechecks)
npm run preview   # preview production build
```

## How It Connects

- `VITE_WP_URL` is the WordPress origin used by `src/services/api.ts` and
  `src/services/wp.ts` for custom `zyra/v1` endpoints and WooCommerce REST
  helpers.
- `VITE_API_URL` is the WooCommerce Store API base used by
  `src/services/wcStore.ts` (catalog, cart, checkout).
- In local dev, Vite proxies `/zyra-api/*` to
  `VITE_WP_URL/wp-json/wc/store/v1/*` (see `vite.config.ts`), so the default
  local Store API base is `/zyra-api`.
- `src/services/catalogCache.ts` caches catalog responses in browser storage to
  reduce repeated Store API reads.

## Current Status

- Active storefront flows: home, shop, product details, cart, checkout, order
  success, wishlist, account, auth, order tracking, and policy pages.
- Cart and checkout are backed by the WooCommerce Store API.
- Account, order history, and order tracking use the existing WordPress
  endpoints exposed to the storefront.
- `npm run lint`, `npm run test`, `npm run typecheck`, and `npm run build`
  pass on the current codebase.

## Deployment Notes

- Run `npm run build`; Vite emits the static site to `dist/`.
- Set `VITE_WP_URL` in the hosting environment.
- Do not rely on the `VITE_API_URL` default unless the host also provides the
  `/zyra-api` rewrite. For production, either set `VITE_API_URL` to the full
  Store API URL or configure the same rewrite.
- Proxy `/zyra-api/*` to `https://zyraluxe.in/wp-json/wc/store/v1/*` (the same rewrite used by the Vite dev proxy). The built app calls `/zyra-api` at runtime.
- Ensure `https://zyraluxe.in` CORS permits the production storefront origin for `wp-json` and `zyra/v1` requests.

Netlify example (`public/_redirects`):

```txt
/zyra-api/*  https://zyraluxe.in/wp-json/wc/store/v1/:splat  200
/*           /index.html                                    200
```

## Project Structure

```text
src/
  components/   Shared UI (layout, product cards, common)
  context/      Cart, wishlist, auth, and toast providers
  hooks/        Shared hooks
  pages/        Route-level screens
  services/     WordPress/WooCommerce/Store API clients
  types/        Shared TypeScript types
  utils/        Formatting and helper utilities
```

## Notes

- The checkout flow creates WooCommerce orders through the Store API.
- Payment-gateway redirect handling is not implemented yet; confirm the live
  payment path before relying on non-COD gateways.
```