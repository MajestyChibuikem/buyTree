# BuyTree — Frontend

The React app for BuyTree: white-label storefronts for sellers in Nigeria. Each seller gets their own branded shop at `/shop/:shopSlug` that they share with their customers; BuyTree handles payments, orders, analytics and disputes behind the scenes.

Think Shopify, not Amazon — there is no central marketplace feed.

## Tech Stack

- React 19 + Vite
- Tailwind CSS
- Framer Motion and Lenis for animation and smooth scrolling
- React Router 7
- Axios, with a small in-memory GET cache (`src/services/api.js`) that is cleared on every mutation
- react-helmet-async for per-shop SEO tags
- heic2any to convert iPhone HEIC photos to JPEG in the browser before upload

## Main Routes

| Route | Who | What |
|---|---|---|
| `/` | Everyone | BuyTree home page |
| `/demo` | Prospective sellers | "See How It Works": set up a demo shop that runs in the browser |
| `/waitlist` | Prospective sellers | Early-access sign-up ("Launch Your Store") |
| `/shop/:shopSlug` | Buyers | A seller's branded storefront |
| `/shop/:shopSlug/product/:productSlug` | Buyers | Product page |
| `/shop/:shopSlug/cart`, `/shop/:shopSlug/checkout` | Buyers (guests allowed) | That shop's cart and Paystack checkout |
| `/shop/:shopSlug/orders` | Buyers (guests allowed) | Order lookup, and orders placed at that shop from this browser |
| `/shop/:shopSlug/orders/:trackingToken` | Buyers (guests allowed) | Order tracking and reviews; offers guests to save their details |
| `/shop/:shopSlug/login`, `/shop/:shopSlug/signup` | Buyers (optional) | Login for that shop only |
| `/payment/callback` | Buyers (guests allowed) | Where Paystack returns the buyer |
| `/orders` | Buyers (guests allowed) | Order lookup outside any shop |
| `/orders/track/:trackingToken` | Buyers (guests allowed) | Tracking links in emails; opens the order inside its shop |
| `/login`, `/signup` | Sellers | Seller portal sign-in. Buyers only create accounts inside a store |
| `/become-seller` | Sellers without a store | Store setup. All `/seller/*` pages lead here until the store exists |
| `/seller/*` | Sellers | Dashboard, products, orders, analytics |
| `/admin/*` | Admins | Seller approval, orders, platform analytics |

## Project Structure

```
src/
  pages/        One component per route
  components/   Shared UI (auth, orders, reviews, SEO, chat widget)
  context/      AuthContext, ShopContext (the shop in the address), ShopAccountContext (buyer login per shop), CartContext (cart per shop)
  layouts/      Cinematic auth and dashboard layouts
  services/     API client
  demo/         Demo mode: in-browser API, demo shop data, simulated customers
  hooks/        Shared hooks
  utils/        Cache, logger, WhatsApp helpers, brand colours
```

## Getting Started

```bash
npm install
npm run dev
```

Create a `.env` file:

```
VITE_API_URL=http://localhost:5000/api
VITE_LOG_LEVEL=debug   # optional
VITE_SUPABASE_URL=https://<project>.supabase.co   # for the waitlist
VITE_SUPABASE_ANON_KEY=<public anon key>          # for the waitlist
```

Other scripts: `npm run build`, `npm run preview`, `npm run lint`.

## Demo mode

`/demo` lets a visitor open a demo shop (name, brand colour, logo, a starter catalogue) and run it with the real seller pages, without a backend or an account:

- While demo mode is on, `services/api.js` sends every request to `demo/demoApi.js`, which answers the same URLs with the same response shapes from a shop stored in `localStorage`. The demo code is only downloaded when demo mode is on.
- `demo/engine.js` holds the rules (the same order workflow and 5% fee as the backend) and the simulated customers: orders arrive, buyers confirm delivery after the seller sends the order out, and some leave reviews.
- Seller pages refresh themselves when demo data changes (`hooks/useDataRefresh.js`).
- Buying from the demo shop goes through cart, checkout and tracking, with no payment page.
- Exiting keeps the demo shop so the visitor can continue later; "Start over" deletes it.

Product photos in the starter catalogues come from Unsplash, and each one was checked against the product it shows.

## Waitlist

`/waitlist` writes straight to the `waitlist` table in Supabase (backend migration `024_waitlist.sql`) using the public anon key, so it works before the backend is hosted. That role can only add rows; read the list in the Supabase dashboard. To turn it on:

1. Apply `backend/src/migrations/024_waitlist.sql` (with `npm run migrate`, or paste it into the Supabase SQL editor).
2. In the Supabase dashboard, open your project and click **Connect** (or go to Project Settings → API Keys / Data API). Copy the **Project URL** (`https://<project-ref>.supabase.co`) and the **publishable** key (`sb_publishable_…`) or, on older projects, the **anon public** key (starts `eyJ`). Never use the secret or `service_role` key here: the browser can see it.
3. In Vercel → your project → Settings → Environment Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with those values, then redeploy (Vite reads them at build time).

Until then the form says the waitlist isn't connected yet.

## Deployment

Deployed on Vercel (`vercel.json` rewrites all paths to the SPA). The `.npmrc` sets `legacy-peer-deps` so React 19 installs cleanly.

## License

MIT
