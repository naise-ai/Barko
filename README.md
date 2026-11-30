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

The API uses in-memory demo storage locally when `MONGODB_URI` is omitted. When MongoDB is configured, it persists products, session carts, and demo orders in MongoDB. Production startup requires both `MONGODB_URI` and `WEB_ORIGIN`; the health endpoint reports whether the database is ready.

## Deploy both services to Vercel

1. Create a MongoDB Atlas database and database user.
2. Push the repository to GitHub and import it into [Vercel](https://vercel.com/new). Keep the project root at the repository root so Vercel can read [`vercel.json`](./vercel.json).
3. Configure `MONGODB_URI` on the Vercel `api` service and `WEB_ORIGIN` to the Vercel project origin (for example `https://barko.vercel.app`, without a trailing slash). Keep the Atlas URI in Vercel environment settings, not in source control.
4. Deploy and verify `https://<your-project>.vercel.app/api/v1/health` reports `ok: true` and `database: "connected"`.

The root `vercel.json` declares two services. Requests under `/api/` are routed to the Express API, and all other paths go to the Next.js storefront. The storefront currently does not call the API, so no service binding is configured. The API opens its MongoDB connection lazily when invoked by Vercel.

### Deploy the API to Render instead

If you prefer a separate Render API, create the Render Blueprint from [`render.yaml`](./render.yaml), then set `MONGODB_URI` and the storefront's `WEB_ORIGIN` in the Render service environment. The API seeds the synthetic catalog once; it does not overwrite existing catalog records on subsequent deployments.

### Current backend scope

- Products, per-session carts, and demo order snapshots are stored in MongoDB when configured.
- The cart API accepts an `X-Session-Id` header. If omitted, it creates and returns one; clients should retain and resend it.
- Checkout creates an order with status `DEMO_CREATED`. No payment is taken, no shipping/address details are stored, and this is not a live commerce system.
- The current storefront still uses its local demo catalog/cart and does not yet call the API. Connecting the storefront, adding customer authentication/admin workflows, and integrating payment or shipping providers are separate steps.
