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
| `/shop/:shopSlug` | Buyers | A seller's branded storefront |
| `/shop/:shopSlug/product/:productSlug` | Buyers | Product page |
| `/cart`, `/checkout`, `/payment/callback` | Buyers (guests allowed) | Cart and Paystack checkout |
| `/orders` | Buyers (guests allowed) | Order lookup and history |
| `/orders/track/:trackingToken` | Buyers (guests allowed) | Order tracking and reviews |
| `/login`, `/signup` | Sellers | Seller portal sign-in |
| `/seller/*` | Sellers | Dashboard, products, orders, analytics |
| `/admin/*` | Admins | Seller approval, orders, platform analytics |

## Project Structure

```
src/
  pages/        One component per route
  components/   Shared UI (auth, orders, reviews, SEO, chat widget)
  context/      AuthContext, CartContext (per-shop carts), ShopContext (branding)
  layouts/      Cinematic auth and dashboard layouts
  services/     API client
  utils/        Cache, logger, WhatsApp helpers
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
```

Other scripts: `npm run build`, `npm run preview`, `npm run lint`.

## Deployment

Deployed on Vercel (`vercel.json` rewrites all paths to the SPA). The `.npmrc` sets `legacy-peer-deps` so React 19 installs cleanly.

## License

MIT
