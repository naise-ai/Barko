# Barko

A complete, responsive D2C storefront concept for the pet dental-care PRD. The implementation uses Next.js for the storefront and Express for the API, with MongoDB support enabled through `MONGODB_URI`.

## Important

The product catalog is intentionally synthetic. It must not be used for a real sale until product, veterinary, legal, formulation, quality, content and operations sign-offs exist.

## Run

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`; configure MongoDB if you want local persistence
3. Start both apps: `npm run dev`
4. Open `http://localhost:3000`

API: `http://localhost:4000/api/v1`

## Workspace

- `apps/web` — Next.js App Router storefront
- `apps/api` — Express REST API
- `apps/api/test` — Node test runner checks

The API uses in-memory demo storage locally when `MONGODB_URI` is omitted. When MongoDB is configured, it persists products, customer accounts, activity records, user carts, demo orders, website content and form submissions. Production startup requires `MONGODB_URI`, `WEB_ORIGIN`, and `AUTH_SECRET`; the health endpoint reports whether the database is ready.

## Customer and admin sign-in

- Public marketing and information pages are available without an account. Customers must sign in to use their account, cart and checkout; passwords are stored as scrypt hashes.
- Sign-in cookies are HTTP-only, signed, and expire after 12 hours. The API also enforces authentication, so hiding pages alone is not the security boundary.
- Customer activity records include account creation/sign-in/out, storefront page views, catalog/product views, selector use, cart changes, and demo checkout. Admins can view customer names/emails and recent activity at `/admin`. Activity logging stores route/action metadata, not passwords, payment details, or delivery addresses.
- Admin credentials are configured on the API service with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Admin accounts are not self-registered. Sign in at `/signin?next=/admin` and use those credentials.
- Customer password recovery is available from the sign-in page. The API sends a six-digit, one-minute code through Resend; configure `RESEND_API_KEY` and `PASSWORD_RESET_FROM_EMAIL` on the API service, using a sender address verified with Resend. The reset code can be resent after one minute. These variables are not needed by the web service.
- Set the same randomly generated `AUTH_SECRET` (at least 32 characters) on the web and API services. Never use the development fallback in production. For sensitive real-customer use, add rate limiting, privacy/retention controls, and a reviewed privacy notice before launch.
- Local in-memory users, activity, carts, orders, website content and form submissions are temporary and reset when the API restarts. Configure MongoDB for persistence; production refuses to start without it.

## Website pages and content management

- The public site includes Home, About, Services & Products, Blog & Insights, Careers, Contact, Clients & Partners, Testimonials, FAQs, Privacy Policy and Terms of Service. Shared header/footer navigation connects the pages.
- Sign in with the configured admin account and open `/admin` to manage website content and catalog entries. Admins can add, edit, publish/draft and delete page content, media URLs and products/prices. Draft content is only visible in the admin panel; published content is read from the API on each request so updates do not need a web rebuild.
- Contact enquiries and career applications are validated by the API and visible in the admin submissions inbox; admins can manually delete submissions. They include personal information; do not send sensitive information. There is no automated retention/export/correction workflow, and the privacy notice requires review before real customer use.
- CMS text is rendered as plain text, not executable HTML. Media URLs must be site-relative paths or HTTPS URLs. API routes validate page, fields and product prices; server-side admin endpoints require the admin role.
- The default CMS content is careful not to claim unverified staff, clients, testimonials, product approvals or job openings. Replace it only with verified, approved information.

## Deploy both services to Vercel

1. Create a MongoDB Atlas database and database user.
2. Push the repository to GitHub and import it into [Vercel](https://vercel.com/new). Set the Framework Preset to **Services** and leave Root Directory blank (the repository root) so Vercel reads [`vercel.json`](./vercel.json) and builds both services.
3. Configure `MONGODB_URI`, `WEB_ORIGIN`, `ADMIN_EMAIL`, a strong `ADMIN_PASSWORD`, `RESEND_API_KEY`, and `PASSWORD_RESET_FROM_EMAIL` on the Vercel `api` service. Set the same generated `AUTH_SECRET` on both services. The `web` service receives its API URL automatically through the service binding in `vercel.json`; keep all secrets and the Atlas URI in Vercel environment settings, not in source control.
4. Deploy and verify `https://<your-project>.vercel.app/api/v1/health` reports `ok: true` and `database: "connected"`.

The root `vercel.json` declares two services. Requests under `/api/` are routed to the Express API, and all other paths go to the Next.js storefront. Server-side storefront requests use a deployment-aware service binding to reach the API. The storefront uses the API for catalog reads, session carts, and demo checkout records. The API opens its MongoDB connection lazily when invoked by Vercel.

### Deploy the API to Render instead

If you prefer a separate Render API, create the Render Blueprint from [`render.yaml`](./render.yaml), then set `MONGODB_URI`, the storefront's `WEB_ORIGIN`, `RESEND_API_KEY`, and `PASSWORD_RESET_FROM_EMAIL` in the API service environment, and set `API_BASE_URL` in the web service to the API's public origin. The API seeds the synthetic catalog once; it does not overwrite existing catalog records on subsequent deployments.

### Current backend scope

- The home/shop/product pages read the public API catalog. Cart and checkout actions require a customer account; carts are tied to the authenticated account. MongoDB stores records when configured, otherwise the API uses temporary in-memory demo storage.
- Checkout records a `DEMO_CREATED` order from the API cart and clears that cart. No payment is taken, and the delivery fields in the preview are not submitted or stored.
- The admin overview reports catalog records, carts with items, demo-order count, demo-order value, and products awaiting approval. These are operational demo records, not website visits, conversion rates, paid orders, or revenue.
- In-memory counts reset when the API process restarts. Configure MongoDB for persistence.
- Admin pages and admin API routes require a configured admin login. Customer data is limited to account name/email, activity metadata and demo order association; no delivery address or payment details are collected.
- Products and prices are synthetic; this is not a live commerce system. Product approval, payment and shipping providers, account recovery, rate limiting, and privacy-reviewed data-retention policies remain launch requirements.
