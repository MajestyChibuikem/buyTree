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

