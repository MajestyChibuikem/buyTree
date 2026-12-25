# BuyTree Launch Readiness Audit

_December 2026. Every finding below was checked against the code; file references point to where it happens._

## Verdict

Not ready, and the gap is not polish. **The path money takes through the system is broken end to end**: taking payment, creating the order, paying the seller, refunding the buyer and resolving disputes. The storefronts, dashboards and design are in good shape. Below them, the parts that make BuyTree trustworthy are either not working or not built yet.

---

## 1. Money path (blocking)

| # | Problem | Where | What happens |
|---|---|---|---|
| 1.1 | `verifyPayment` uses `validatedItems`, which only exists inside `createOrder` | `orderController.js:354` | A `ReferenceError` is thrown after the order rows are inserted, so **every successful payment ends in a 500**. The buyer is charged and sees an error. Introduced in `31d8d72` (guest checkout). |
| 1.2 | Transactions are not real transactions | `config/database.js` exports a `Pool`; `BEGIN`/`COMMIT`/`ROLLBACK` go through `pool.query` | Each query can run on a different connection, so a "rollback" may undo nothing. Combined with 1.1, you get half-created orders and stock taken off for orders that don't exist. A retry then returns "Payment already verified" for those broken orders. |
| 1.3 | No Paystack webhook | `order.routes.js` | Orders are only created when the buyer's browser comes back to `/payment/callback`. If the buyer closes the tab or loses signal, they've paid and no order exists. |
| 1.4 | Overselling | `createOrder` checks stock; `verifyPayment` subtracts it without checking again | If two buyers pay for the last item, the second one hits `CHECK (quantity_available >= 0)` *after paying*: paid, no order, and no way to refund. |
| 1.5 | No refunds anywhere | `updateOrderStatus` (cancellation removed "until Paystack refund integration"), `adminResolveDispute` | Resolving a dispute writes `refund_amount` to a row. No money moves. |
| 1.6 | Payouts do not exist | `payout_status = 'scheduled'` is set in three places; nothing ever reads it | `createOrder` looks up the seller's subaccount but never sends it to Paystack, so **100% of the money lands in BuyTree's account** and nothing pays sellers out. |
| 1.7 | Sellers can mark their own orders delivered | `updateOrderStatus` allows `in_transit → delivered` | That schedules the payout without the buyer confirming, which contradicts "paid after the buyer confirms delivery". |
| 1.8 | The 48-hour dispute window isn't enforced | `can_dispute DEFAULT TRUE` in `003_cart_and_orders.sql`, never set to false | Buyers can dispute at any time. An open dispute doesn't hold the payout. |
| 1.9 | No admin screen for disputes | Backend routes exist; the frontend only shows a count on `AdminDashboard` | Admins can't read or resolve a dispute. |
| 1.10 | Amounts in kobo are computed with decimals | `amount: totalAmount * 100` | e.g. `4999.99 * 100 = 499998.99999999994`, which Paystack rejects. Money should be stored and computed in whole kobo. |
| 1.11 | Payment references can collide | `` `BT-${Date.now()}-guest` `` | Two guests checking out in the same millisecond get the same reference. |

**Decided (December 2026): split at payment.** Paystack sends the seller 95% of each payment, normally the next working day, and BuyTree keeps 5% and pays Paystack's fee from it. Fixes 1.6; see "Automatic payouts" in section 8.

The cost is that BuyTree can't hold money while a delivery or dispute is open. If a seller has been paid and an order goes wrong, BuyTree is responsible for the refund and has to recover it from the seller. The alternative, holding the money and paying out after delivery with Paystack Transfers, needs a registered business, Paystack's approval for manual payouts, and advice on Central Bank rules.

## 2. Sellers can't run a business yet

| # | Problem | Where |
|---|---|---|
| 2.1 | **Sellers never see guest orders.** Both seller order queries do an inner join on `users` by `buyer_id`, and guest orders have no `buyer_id`, so they drop out. Guest checkout is now the main way to buy. | `getSellerOrders`, `getSellerOrdersByStatus` |
| 2.2 | The order total shown with pagination doesn't match the list, because the count query skips that join | `getSellerOrdersByStatus` |
| 2.3 | Seller approval has no effect. `verification_status` is only read in `adminController`; signup sets `is_verified = true`; shop pages, product pages and checkout never check it. A suspended seller can keep selling. | `sellerController.js:131`, shop and product controllers, `createOrder` |
| 2.4 | Choosing bank code `001` skips bank verification and creates a fake subaccount, and that code path is live in production | `sellerController.js:51`, `:85` |
| 2.5 | Emails are sent inside the "transaction" with nothing catching failures, so if the email service is down, the seller can't change an order's status | `updateOrderStatus` |

## 3. Security and privacy

| # | Problem | Where |
|---|---|---|
| 3.1 | The tracking token contains the buyer's email, scrambled with a key written into the code (`'buytree_secret'`). Anyone who has seen the code can read the email back out. **New links fixed:** they are now `BT-` plus 32 random hex characters with no email. Links already sent out still contain it and keep working. | `utils/trackingToken.js` |
| 3.2 | One tracking link shows the buyer's **whole order history across every shop**, including the tracking token of each order. Whoever holds one link can confirm delivery on (which releases the payout) or open a dispute against any of that buyer's orders. **Fixed:** a link returns only its own order (`test/tracking.test.js`). | `getOrderByTrackingToken` |
| 3.3 | Rate limiting is turned off, including on public endpoints: order creation, tracking, guest reviews, and AI chat (which costs money per message) **Fixed:** limits on every endpoint, tighter on login, password reset, checkout, tracking, reviews, uploads and AI (`backend/README.md`, "Rate limits"). Needs `TRUST_PROXY` set when hosted. | `middleware/rateLimits.js` |
| 3.4 | Raw `error.message` is sent back to clients in nearly every handler | everywhere |
| 3.5 | The login token is stored in `localStorage`, lasts 7 days, and can't be revoked | `AuthContext.jsx`, `authController.js:7` |
| 3.6 | The health check opens a new database pool on every request | `app.js` `/api/health` |

## 4. Engineering foundation

| # | Problem |
|---|---|
| 4.1 | **There are no tests at all.** For a payments product, the money path needs integration tests running against Paystack test mode. |
| 4.2 | **A fresh database can't be built.** The `reviews`, `order_status_history` and `order_seller_notes` tables are only created in the old `backend/migrations/` folder, which `npm run migrate` never runs. `021` then tries to alter `reviews` and fails. |
| 4.3 | The frontend ships as one 2 MB JavaScript file. Buyers on mobile data download the admin and home-page animation code just to view a shop. |
| 4.4 | Logs only go to the console, and there's no error tracking. Nobody would find out about 1.1 in production. |

## 5. Pages and design consistency

Checked by reading every page and opening each one in a browser at desktop width (1024px) and phone width (375px). Seller and admin pages were viewed with a throwaway mock API standing in for the backend.

**Update:** every page now uses the cinematic design (branch `feat/cinematic-ui`, see the end of section 8). The two lists below are the original findings.

**Routes:** all 24 pages exist and every one is routed. Every internal link points at a real route.

**Using the new cinematic design (15):** Home, Login, Signup, Forgot/Reset Password, Shop, Product, Cart, Checkout, Orders lookup, Order tracking, Seller Overview/Products/Orders/Analytics.

**Still in the old design (8):**

| Page | Who sees it | Old style |
|---|---|---|
| `PaymentCallback` | **Every buyer, right after paying** | Grey card with a green button |
| `Landing` (`/buy-tree/become-a-seller`) | Prospective sellers | Green SaaS page. Copy says "campus community" and "money hits your account immediately", which is wrong on both counts. |
| `BecomeSeller` | New sellers | Green form. Also logs a React "setState during render" error. |
| `SellerOrderManagement` | Sellers (no link points to it) | Grey/green, with coloured stat cards |
| `AdminDashboard`, `AdminSellers`, `AdminOrders` | Admins | Grey tables, red logout button, no sidebar |
| `AdminAnalytics` | Admins | An even older set of global CSS classes (`page-container`, `btn-secondary`). Also calls `axios` directly instead of the shared API client. |

**Shared components still in the old style:** `OrderDetailModal` and `OrderStatusWorkflow` (only used by the old order page), `ChatWidget` (shown on every shop page), and `ReviewList` (half converted, shown on every product page).

**Layout bugs found in the browser:**
- **The seller dashboard is unusable on a phone.** At 375px the sidebar opens expanded and covers most of the screen, leaving the content in a thin strip. `CinematicDashboardLayout` has no mobile handling at all. Most Nigerian sellers will run their shop from a phone.
- ~~The home-page "BUYTREE" headline overflows: the screen shows "UYTRE" at 1024px and "YTR" on a phone.~~ Fixed: it's sized from the screen width.
- The "+ Add Product" button on Seller Products is pushed against the right edge at 1024px.
- The Checkout order summary looked cut off on the right at 1024px. This needs checking with a real cart.
- There's no error boundary, so one component crash blanks the whole app with a white screen.
- `ShopContext` reads the literal string `"undefined"` from localStorage and logs a JSON parse error.

**Pages and features that should exist but don't:**
- **Shop branding settings.** The core promise is "your logo, your colors", yet there's no settings page and no API to update a shop. `shop_logo_url` exists in the schema but nothing ever writes to it; there's no color column; and `Shop.jsx` reads a `shop_cover_url` that no migration creates.
- **Terms and Privacy pages.** Checkout tells buyers "you agree to our terms and conditions" and links nowhere.
- **Admin disputes and bypass-flag pages.** The backend endpoints exist; there's no screen for them.
- **A seller payouts page** listing what Paystack has paid out.
- **A real 404 page.** Unknown URLs quietly redirect to the home page.
- Dead buttons on the home page: "Get Template" (left over from the template it was built from), and Features, Privacy and Terms in the footer.

## 6. Product questions (decisions, not bugs)

- **Delivery.** The delivery fee is hardcoded to 0 and sellers deliver themselves. Who delivers, who pays for it, and who proves it happened is the hardest part of e-commerce in Nigeria, and it drives the dispute rules.
- **How buyers hear about their order.** Tracking currently arrives by email. Nigerian buyers live on WhatsApp.
- **Seller onboarding.** How long it takes a seller to go from signing up to their first shared link.

---

## 7. Found while doing Phase 0

- **No order email was ever sent.** `emailService.js` called `nodemailer.createTransporter`, which doesn't exist (the function is `createTransport`). Every order confirmation (the guest buyer's only copy of their tracking link) and every status update failed. The seller new-order email existed but nothing called it. Fixed; password reset emails were never affected.
- **Seller signup failed on a database built from migrations.** 005 renamed `bank_account_number` to `account_number_old` but kept it `NOT NULL`, and 006's fix targeted the old name. Fixed by 023, which is safe to run on the live database.
- **One payment could only ever create one order** (`orders.paystack_reference` is `UNIQUE`), so a cart with two sellers would have failed after payment. Checkout now takes one shop per payment, which matches the per-shop storefronts.
- **The order status trigger from 010b writes its own history row**, so each status change is recorded twice (once by the trigger with no user, once by the app). Harmless, but the order timeline should be de-duplicated when it's redesigned.
- **Checkout showed buyers a "Platform fee (5%)" line** that wasn't added to their total, since the fee comes out of the seller's share. Fixed: buyers no longer see the fee in the cart, at checkout or on the receipt, and the server doesn't send it to them.

## Phase 0 status

Done, with 32 tests (`npm test` in `backend/`) running against a real Postgres built from the migrations:

- [x] Test harness: Node test runner, a throwaway Postgres 17, fake Paystack. As a check, putting back the missing stock lock (1.4) and the guest-dropping join (2.1) made their tests fail.
- [x] A fresh database builds from `npm run migrate` (4.2), including the old `backend/migrations/` files, now 010a–010c
- [x] Real transactions via `db.withTransaction()` (1.2)
- [x] Payment verification fixed (1.1): orders are created from a server-side payment intent, not Paystack metadata
- [x] Paystack webhook with signature check (1.3); the webhook and the callback are idempotent, even when they arrive together
- [x] Stock re-checked under row locks after payment (1.4); a sold-out payment is recorded as `needs_refund` instead of lost
- [x] Money computed in whole kobo (1.10), unique payment references (1.11), and the amount paid checked against the amount priced
- [x] Sellers and admins see guest orders (2.1); search and pagination totals agree (2.2); admin order search no longer errors
- [x] Status changes and delivery confirmations are atomic and safe under double clicks; emails are sent after commit (2.5)

**Before deploying:**
1. Production records 001–018 in its `migrations` table, so `npm run migrate` will run 010a–010c, 019–021, 022, 023 and 024. All of them are safe whether or not they were already applied by hand (021 was not, and was fixed). A test reproduces exactly this state.
2. Add the webhook URL in the Paystack dashboard (see `backend/README.md`) once the backend is hosted.

## 8. Demo mode and waitlist (branch `feat/demo-mode`)

The live site has no backend yet, so "See How It Works" and "Launch Your Store" couldn't work. Now:

- **`/demo`** opens a demo shop in the visitor's browser and runs it with the real seller pages. Simulated customers buy, the seller fulfils, buyers confirm and review. See `frontend/README.md`.
- **`/waitlist`** collects early-access sign-ups into Supabase (migration 024; anon can insert, never read).
- **The seller dashboard works on phones:** a top bar and slide-out menu below laptop width, and order cards instead of a sideways-scrolling table.
- **Storefront branding, first pass:** a shop's brand colour drives its storefront accent and its logo shows in the header. The real backend still has no `brand_color` column, no `shop_cover_url` column and no settings page (section 5, "Shop branding settings"; Phase 3).

Real bugs found and fixed along the way (all affect the real app, not just the demo):

- **Sellers couldn't see what was ordered.** The seller order list returned no items, so there was nothing to pack from. It now returns the items (name, price, quantity, photo), and the order popup lists them.
- **The order popup always showed a ₦0 platform fee** because the API didn't send `platform_fee`. Fixed, along with order notes.
- **Every product showed "Inactive"** on the seller's products page, because the API didn't send `is_active`. Fixed.
- **The order popup and the product form opened behind the sidebar** on desktop. They now render above it.
- **Shop pages listed every category**, even ones the shop doesn't sell. They now list only the shop's own.

Fixed afterwards (branch `fix/tracking-popups-headings`):

- **Tracking links no longer expose the buyer's other orders** (3.2), and new links no longer carry the buyer's email (3.1).
- **Popups and menus close with Escape:** the order popup, the product form, the delivery and share popups, the admin action popup, the phone menu and the demo menu. They don't close while a save is in progress.
- **Big figures fit small phones.** An amount like ₦12,450,000 used to break across two lines in the middle of the number, and "Products" was close to splitting. The large figures and headings now scale with the screen width below 640px. The tracking steps no longer run together on phones.

**Automatic payouts** (branch `feat/automatic-seller-payouts`), fixing 1.6 and 2.4:

- **Paystack splits every payment** with the account the seller signed up with. An order's `payout_status` is `automatic` when Paystack confirms the split, and `pending` when it didn't and BuyTree owes the seller.
- **The test bank is gone.** It isn't listed, code `001` is refused, and a store made with it can't take payments.
- **Sellers are told the truth about payouts.** Pages promised instant money, or money held until after delivery. "Pending Payouts" always showed ₦0.

Still to do before real money:

- Try a refund on a split payment in Paystack's test mode. Its docs don't say whether any of it comes back from the seller.
- Get sellers to agree, in the terms, to return money for orders they don't deliver.
- A way for sellers to change their bank account. Stores without a working one can't sell.
- Stores created with a test key have test payout accounts, which won't exist under the live key.
- On small orders paid with international cards, Paystack's fee (3.9% + ₦100) is more than BuyTree's 5%.

Fixed afterwards (branch `feat/mobile-product-page`):

- **Buyers can check out without an account.** This audit missed it: the server and the checkout page accepted guests, but "Buy now" and every cart button sent them to the login page, and a guest's cart didn't record which seller each item came from.
- **Each shop is walled off.** Every shop has its own cart, checkout and orders pages under its own address. Adding at one shop used to clear the cart from another; now neither touches the other, and one payment only ever covers one shop.
- **New sellers reach store setup.** Signing up used to open a dashboard with an error and no way to create a store. Every seller page now leads to setup until the store exists.
- **A taken store name says so.** It used to fail with "Failed to register as seller" after creating a payout account at Paystack, and again on each retry.
- **Buyer accounts are optional and signed in to per shop.** Creating an account at a shop used to make the buyer a seller. The same email and password work at every shop, but a login at one opens nothing at another or in the seller portal.
- **Password reset works.** It wrote to a column that doesn't exist, and its pages called a wrong address, so nobody could have reset a password.
- **A wrong password on the seller login shows its message.** The page used to reload and lose it.
- **The shop chat no longer sends visitors to the seller login page.** It needs a login, so only signed-in buyers see it.
- **Product photos show on phones.** The main photo was 0px tall on phones and tablets.

**One design everywhere** (branch `feat/cinematic-ui`):

- **All 8 old pages and the leftover components were restyled**, and about 830 lines of unused old CSS were removed. Admin pages share the seller dashboard's layout and turn into cards on phones.
- **The old order page is gone.** Nothing linked to it. Its progress bar, status notes and WhatsApp link to the buyer moved into the seller's Orders page, and `/seller/order-management` redirects there. Its 30-day revenue and last-24-hours figures were dropped.
- **Order tracking works after an order is sent out.** The pages and emails expected a `shipped` status that the backend never uses. Once a seller sent an order out, the buyer's progress bar went blank, no email went out, and the button to confirm delivery only appeared when it was too late to work.
- **The payment result page no longer invites a second payment.** If a payment can't be confirmed, it tells the buyer not to pay again if they were charged, and lets them check again.

Still to fix on these pages:

- The home page claims "100+ stores launched", "5,000+ orders delivered" and "10+ campuses connected" before launch.
- "Export CSV" on the seller's Orders page does nothing.

## Proposed roadmap

**Phase 0: Stop the bleeding** (a few weeks)
Set up a test harness. Use real transactions (`pool.connect()` with one client per transaction). Fix `verifyPayment`. Add a webhook and make order creation idempotent, so the webhook and the browser callback both create exactly one order. Re-check stock when the order is created, inside a transaction (`SELECT … FOR UPDATE`). Compute money in kobo. Make guest orders visible to sellers. Make migrations build a fresh database.

**Phase 1: Money model**
~~Decide between splitting at payment and holding then paying out. Then build payouts~~ (done: split at payment). Build refunds, the 48-hour window and the admin dispute screen. Only the buyer or the window running out may mark an order delivered.

**Phase 2: Trust and security**
~~Replace tracking tokens with random, unguessable ones and stop returning other orders through them~~ (done for new links). Enforce seller approval everywhere. ~~Remove the test-bank shortcuts~~ (done). ~~Turn rate limiting on~~ (done). Stop leaking errors to clients.

**Phase 3: Seller and buyer experience**
A mobile layout for the seller dashboard (first pass done in section 8). A shop branding settings page and API. ~~Move the 8 remaining pages and 4 components to the cinematic design~~ (done). Terms and Privacy pages, an admin disputes page, a 404 page, an error boundary. Delivery model, WhatsApp notifications, onboarding.

**Phase 4: Performance, observability, AI**
Split the frontend bundle, add error tracking, then switch on the AI features.

**Then:** a private beta with 3–5 real sellers and real (small) money, before any public launch.
