# BuyTree

White-label e-commerce infrastructure for sellers in Nigeria. BuyTree gives each seller their own branded storefront — their logo, their colors, their link — powered entirely by BuyTree behind the scenes.

This is not a marketplace. There is no public product feed or central discovery page. Each seller gets an independent store at a custom link (e.g. `buytree.ng/shop/shopname`) that they share directly with their own customers. BuyTree is the invisible infrastructure: payments, order management, analytics, and dispute resolution.

Think Shopify, not Amazon.

## What Sellers Get

- A branded storefront (custom logo, background color, shop name)
- A dedicated store link matching their brand name
- Product and inventory management (with in-browser HEIC → JPEG conversion for iPhone photos)
- Order tracking and fulfillment tools
- Paystack-powered payments with automatic payout: Paystack sends each seller their share, normally the next working day
- Analytics and revenue tracking
- Dispute resolution with buyer protection

## What Buyers Experience

- A seller-branded shopping experience — BuyTree branding is minimal/invisible
- **Guest checkout** — no account needed to buy
- Cart, checkout, and payment via Paystack
- Order tracking via a secure tracking link, plus an order lookup page at `/orders`
- Order status: Paid → Ready for Pickup → In Transit → Delivered
- Reviews left straight from the order page (guests included)
- 48-hour dispute window after delivery confirmation
- Minimum order value: ₦4,000

## Platform Rules

- BuyTree takes a 5% fee on every transaction
- Sellers must be approved by a BuyTree admin before going live
- Paystack splits each payment: 95% goes to the seller's bank, normally the next working day, and 5% to BuyTree, which pays Paystack's fee from it

## Tech Stack

- **Frontend**: React 19 + Vite + Tailwind CSS + Framer Motion + Lenis
- **Backend**: Node.js + Express
- **Database**: PostgreSQL (Supabase, with row-level security)
- **Payments**: Paystack
- **Image storage**: Cloudinary
- **Email**: Nodemailer (SMTP)
- **AI (in progress)**: Claude API via `@anthropic-ai/sdk` — see [docs/AI_FEATURES.md](docs/AI_FEATURES.md)

## Repository Layout

```
backend/    Express API (src/), SQL migrations (src/migrations/), seed scripts
frontend/   React app (Vite)
docs/       Launch readiness, architecture, design language, logging, AI plan
```

## Local Setup

### Backend

```bash
cd backend
npm install
npm run migrate   # runs backend/src/migrations in order
npm run dev
```

Environment variables (`backend/.env`):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `JWT_SECRET` | Auth token signing |
| `PAYSTACK_SECRET_KEY` | Payments |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image uploads |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Outgoing email |
| `FRONTEND_URL` | CORS and links in emails |
| `ANTHROPIC_API_KEY` | AI features (optional) |
| `PORT`, `NODE_ENV`, `LOG_LEVEL` | Server config |

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Environment variables (`frontend/.env`): `VITE_API_URL` (backend base URL), `VITE_LOG_LEVEL` (optional).

## Deployment

- Backend: Railway (`backend/railway.json`)
- Frontend: Vercel (`frontend/vercel.json`). The frontend is also mirrored to a public repo with:

  ```bash
  git subtree push --prefix=frontend public main
  ```

## Further Reading

- [Backend](backend/README.md): setup, payments, rate limits, tests, seed data, admin accounts
- [Frontend](frontend/README.md): setup, demo mode, waitlist
- [Launch readiness](docs/LAUNCH_READINESS.md): what's fixed, what's left before launch, including security
- [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md)
- [Design language](docs/CINEMATIC-DESIGN-LANGUAGE.md)
- [Logging](docs/LOGGING.md)
- [AI features plan](docs/AI_FEATURES.md)
- [Engineering wins](docs/ENGINEERING_WINS.md) (post drafts)

## License

MIT
