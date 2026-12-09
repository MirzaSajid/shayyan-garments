# Shayyan Garments

## Run locally

```powershell
npm install
npm run dev
```

The storefront runs on Vite and the CRM API runs on port `3001`.

## Production deployment

Deploy this as a Node.js web service so the Express API and storefront share one origin.

1. Use Node.js `20.19+` or `22.12+`.
2. Set the build command to `npm ci && npm run build`.
3. Set the start command to `npm start`. Express serves the generated `dist` storefront and `/api` endpoints; the hosting platform's `PORT` environment variable is used automatically.
4. Configure the Supabase, administrator, and Gemini server variables listed above in the hosting platform. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` before building because Vite embeds these public values in the storefront bundle. Never expose `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` as `VITE_*` variables.
5. Apply the Supabase SQL setup for the target project and add the production site URL to Supabase Authentication's allowed redirect URLs. Keep `.env` out of source control.

### CRM subdomain

The CRM can share the existing service and database at `https://crm.shayyangarments.com/`. Add that custom domain to the existing Render service, create the DNS record Render requests, and wait until the domain and certificate are verified. Add `https://crm.shayyangarments.com/**` to the Supabase Authentication allowed redirect URLs for administrator password resets.

After the CRM domain is reachable, set the build-time variable `VITE_CRM_SUBDOMAIN_ENABLED=true` on Render and redeploy. The old storefront `/#admin` link then redirects to the CRM subdomain. Leave the variable unset or `false` until the domain is ready; localhost and existing password-reset links continue to work. Administrator sessions are scoped to each origin, so sign in again on the CRM domain. The existing server-side admin authorization remains necessary; a separate subdomain alone is not an access control.

## Customer email verification

Customer signup sends its confirmation link back to the storefront at `/#auth`. In Supabase → Authentication → URL Configuration, set the Site URL to the production site's origin and add the production origin (and `http://localhost:5173/**` for local development) to the allowed redirect URLs. The confirmation page then displays a success message instead of treating the auth callback as an unknown route.

After signup, signing in or continuing to shop returns the customer to the homepage rather than My Orders. Existing customers signing in from My Orders or checkout still return to the page they requested.

To brand the email body, paste [`supabase/templates/confirm-signup.html`](./supabase/templates/confirm-signup.html) into Supabase → Authentication → Email Templates → Confirm signup. Keep `{{ .ConfirmationURL }}` as the button link so Supabase can verify the token and return the customer to the site. Supabase's default sender address/display name is controlled by its email service; configure custom SMTP in Supabase and set the sender name/address there if you want the message to come from Shayyan Garments.

## Connect the admin CRM to Supabase

The CRM reads and updates Supabase records only. It does not seed sample orders, customers, or dashboard metrics.

1. Create a new Supabase project with the Data API enabled and automatic RLS enabled. Keep automatic API grants for new tables disabled; the setup SQL grants access explicitly to `service_role`.
2. In the Supabase SQL Editor, run [`supabase/migrations/202612030001_initial_crm_schema.sql`](./supabase/migrations/202612030001_initial_crm_schema.sql) once for a new, empty project. Then run [`supabase/patches/product_category_management.sql`](./supabase/patches/product_category_management.sql) to add the product-management fields, delivered-sales ranking, best-price checkout, and the ten requested category/subcategory lists. The patch also merges legacy `TRACK SUITS` and `TROUSERS` categories into their new categories. For an existing project, run only the product-management patch; do not rerun the initial schema.
3. Run [`supabase/migrations/202612090001_product_reviews.sql`](./supabase/migrations/202612090001_product_reviews.sql) in the SQL Editor for every project before deploying the product-review feature.
4. Create an administrator account in Supabase Authentication.
5. Copy `.env.example` to `.env` and set:
   - `SUPABASE_URL`: the project URL.
   - `SUPABASE_ANON_KEY`: the project's publishable/anon key.
   - `SUPABASE_SERVICE_ROLE_KEY`: the service-role secret.
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: the project URL and publishable key used by customer authentication.
   - `ADMIN_EMAIL`: the exact email for the Supabase administrator account.
   - `GEMINI_API_KEY`: a Google AI Studio API key for the customer-support assistant; keep it server-only.
   - `GEMINI_MODEL`: optional Gemini model name; defaults to `gemini-flash-lite-latest`.
6. Restart `npm run dev`, then open `/#admin` and sign in with that Supabase account.

Keep `.env` and the service-role key private. The key is used only by the server and must never be added to client-side code or committed. The API checks the signed-in Supabase user against `ADMIN_EMAIL` before allowing CRM reads or writes.

The CRM reads the catalog from Supabase; it does not add sample products. The product-management patch creates the ten requested main categories and subcategories, while administrators can add custom categories and subcategories from CRM. Product season is set per product, independent of its category. Product records include description, SKU, regular/sale prices, up to five JPG/PNG/WebP images (5 MB each), image-to-color assignments, sizes, colors, fabric, fit, stock, Active/Draft status, and Featured/New Arrival/Best Seller flags. Product images tagged with a color are shown when a customer selects that color; a general image is used when no matching color image is assigned. Categories can be featured on the homepage and may have a 0–100% discount. The storefront has a separate Shop view with category/subcategory, size, color, fit, price, search, and sort filters. Best Selling sorts by quantities in Delivered orders only.

On a product page, customers can also browse all product images using the arrows, thumbnails, or a horizontal swipe. Selecting a color-tagged image selects that color for the order; generic images leave the current color unchanged.

Customers may post one public 1–5 star review per product after a matching order is marked Delivered. Reviews publish immediately; customer email and account details are not shown.

The regular price, fixed sale price, product/category markdown, and eligible voucher are considered as competing price choices; the best single price is used and discounts are never stacked. Checkout recalculates the price in the database, stores the discounted unit price in order history, and uses the discounted subtotal for delivery and advance-payment calculations. Removing a category requires choosing a destination and confirming; products and subcategories are preserved. Inventory can be updated, and order statuses can be changed. Stock remains a total quantity per product. Customer signup uses Supabase Auth and syncs new users to the CRM customer table. Customers can open My Account to see their order details and track placed, payment verification, processing, dispatch, delivery, and cancellation status. Checkout requires a signed-in customer, a 50% advance via JazzCash or Meezan Bank, and a transaction screenshot; the remaining balance is Cash on Delivery. Admins review the private payment proof in the CRM and verify it to move the order to Processing. Customers can submit a 1–5 star rating and a message from the footer; the Feedback section lets admins review and mark submissions. Feedback is rate limited to four submissions per IP per 15 minutes.

Products can also have an independent 0–100% markdown. If a product and its category both have discounts, the larger percentage is used rather than stacking them. Each new customer account gets one welcome spin; accounts registered before migration 014 are not granted a retroactive welcome spin. The 8-segment wheel has two 5% prizes, one each of 10%, 15%, and 20%, and three no-prize outcomes. A winning voucher is single-use, tied to that customer, and expires after 30 days. It can replace an item’s existing markdown only when it gives a larger discount. A new spin unlocks after an order’s advance payment is verified.

From CRM → Orders, administrators can print a branded A5 courier/packing slip with the recipient address, order items, payment status, and COD amount.

## Customer AI assistant

The storefront includes an Urdu/English Gemini support chat for product availability, sizing, ordering, delivery, payments, contact details, and social links. It reads only active, in-stock product details from Supabase. It does not receive customer order records or payment proofs; customers use the signed-in My Account page for private order tracking. Chat messages and the product catalog are sent to Google Gemini to generate replies. The API key stays on the server in `.env`; the chat endpoint is limited to 8 requests per minute per client IP.
