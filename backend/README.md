# BuyTree Backend

## Quick Setup Checklist

### 1. Verify Database URL

Your `.env` file should have a valid Supabase connection string:

```bash
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@[YOUR-PROJECT-REF].supabase.co:5432/postgres
```

**How to get it:**
1. Go to https://app.supabase.com/
2. Select your project
3. Go to Project Settings → Database
4. Copy "Connection String" (URI format)
5. Replace `[YOUR-PASSWORD]` with your actual database password

### 2. Test Database Connection

```bash
# Install dependencies first
npm install

# Test connection
node -e "const {Pool}=require('pg');const p=new Pool({connectionString:process.env.DATABASE_URL||require('dotenv').config()&&process.env.DATABASE_URL});p.query('SELECT NOW()').then(r=>console.log('✅ Connected:',r.rows[0].now)).catch(e=>console.error('❌ Failed:',e.message)).finally(()=>p.end())"
```

### 3. Run Migrations

```bash
npm run migrate
```

You should see:
```
🔄 Starting database migrations...
🔄 Running migration: 001_users_and_sellers.sql
✅ 001_users_and_sellers.sql completed
... (more migrations)
✅ All migrations completed successfully!
```

### 4. Start Development Server

```bash
npm run dev
```

## Common Issues

### "ENOTFOUND" or "Connection refused"
- Check your DATABASE_URL is correct
- Verify Supabase project is running
- Check your internet connection

### "Permission denied"
- Your database user needs CREATE TABLE permissions
- Check password is correct (no special characters causing issues)

### "Syntax error" in migrations
- Check the SQL files in `src/migrations/`
- Make sure they're valid PostgreSQL syntax

## Environment Variables

Create `backend/.env` with (there is no `.env.example` in the repo; `.gitignore` excludes it):

```bash
DATABASE_URL=postgresql://...          # Supabase connection string
JWT_SECRET=...                         # Generate with: openssl rand -base64 32
PAYSTACK_SECRET_KEY=sk_test_...       # From Paystack dashboard
PAYSTACK_PUBLIC_KEY=pk_test_...
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
TRUST_PROXY=1                          # When hosted behind a proxy (Render, Railway, Fly…); see Rate limits
```

## Scripts

```bash
npm run dev      # Start dev server (auto-reload)
npm start        # Start production server
npm run migrate  # Run database migrations
npm test         # Run the test suite (see below)
```

## Payments

Checkout prices the cart on the server and saves a **payment intent** before sending the buyer to Paystack. The order is created from that intent once Paystack confirms payment, by whichever arrives first:

- the buyer's browser returning to `/payment/callback` (calls `GET /api/orders/verify/:reference`), or
- Paystack's **webhook**: set it in the Paystack dashboard (Settings → API Keys & Webhooks) to

  ```
  https://<your-api-host>/api/payments/paystack/webhook
  ```

Either path is safe to repeat; an order is created exactly once. If a payment can't be fulfilled (an item sold out while the buyer was paying, or the amount paid doesn't match), the intent is marked `needs_refund` with the reason, instead of being lost. Find those with:

```sql
SELECT reference, buyer_email, amount_kobo, failure_reason, paid_at
FROM payment_intents WHERE status = 'needs_refund';
```

## Rate limits

Defined in `src/middleware/rateLimits.js`. Every `/api` request counts towards a general limit per IP address; the endpoints below have tighter ones. A refused request gets status `429`, a `Retry-After` header, and the usual `{ success: false, message }` body, which the frontend shows.

| What | Limit | Counted per |
|---|---|---|
| Any API request | 600 per 15 min | IP |
| Failed logins | 30 per 15 min, and 10 per 15 min for one email | IP, email |
| Signups | 10 per hour | IP |
| Password reset emails | 10 per hour, and 3 per hour for one email | IP, email |
| Reset token checks and resets | 20 per 15 min | IP |
| Starting a checkout | 20 per 15 min | IP |
| Viewing a tracking link | 120 per 15 min | IP |
| Confirming delivery or opening a dispute by tracking link | 10 per 15 min | IP |
| Posting a review | 20 per hour | IP |
| Image uploads | 100 per hour | account |
| AI features | 10 per minute, and 200 per day | account |

Paystack's webhook and `/api/health` are never limited. Successful logins don't count, so only guessing uses up the login allowance.

**Set `TRUST_PROXY` when you deploy.** Behind a hosting proxy every request seems to come from the proxy, so without it all users share one allowance (and the server logs `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`). Set it to the number of proxies in front of the app, which is `1` on Render, Railway, Fly and Heroku. Don't set it if nothing is in front of the app: clients could then fake their address.

Many Nigerian mobile users share one public IP, so the IP limits are generous; account-based limits do the tight work. Counts are kept in memory, so they reset on restart and aren't shared between server instances. If you run more than one instance, give the limiters a shared store (Redis or Postgres) first. `RATE_LIMITS=off` switches them off outside production; the test suite uses it.

## Waitlist

Migration `024_waitlist.sql` adds the early-access `waitlist` table that the public site writes to directly with Supabase's anon key (see `frontend/README.md`). The anon role may only insert; nobody can read the list except through the dashboard or the service role. To see sign-ups:

```sql
SELECT created_at, email, name, shop_name, what_they_sell, source FROM waitlist ORDER BY created_at DESC;
```

## Seed data

For a local database with something to look at:

```bash
node seed-dummy-data.js   # sellers and products
node seed-order-data.js   # 15–40 orders per seller across every status, spread over 3 months
```

Run them in that order: the order seeder needs sellers with products. Both write to whatever `DATABASE_URL` points at, so never run them against production.

## Admin accounts

There is no signup for admins. Create a normal account, then promote it:

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

Admins sign in through the usual login page and land on `/admin/dashboard`: seller approval and suspension, all orders, revenue analytics, disputes with AI triage, and payment-bypass flags. Approving or suspending a seller is recorded in the `admin_actions` table; resolving disputes and handling bypass flags are not logged there yet.

## Tests

```bash
npm test
```

Runs against a real Postgres 17 with every migration applied, so no database setup is needed: a throwaway server is started automatically (via `embedded-postgres`) and each test file gets its own copy of the migrated database. Paystack is replaced by a local fake; no real payments or emails are made.

To use an existing Postgres instead (e.g. a service container in CI), set `TEST_DATABASE_URL` to a connection string for a user that can create databases.

