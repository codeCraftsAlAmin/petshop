# Petshop Sylhet

Pet food and accessories shop for Sylhet. Customers browse, fill a cart, and send the order on WhatsApp.
Payment is Cash on Delivery. The owner confirms each order on WhatsApp and manages everything from an admin area.

**Stack:** Next.js 16 + TypeScript + Tailwind v4 + Lucide · FastAPI + Pydantic + SQLAlchemy 2.0 async ·
Neon PostgreSQL + Alembic · Redis (sessions, rate limits, cache) · Cloudinary (images).

## Run locally

```bash
# Backend (SQLite is fine locally; Redis is optional, an in-memory store is used without REDIS_URL)
cd backend
python -m venv .venv && . .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                                  # set SECRET_KEY (see the comment in the file)
alembic upgrade head
python -m scripts.seed_demo                           # demo products + demo accounts (never on production)
uvicorn app.main:app --reload
http://127.0.0.1:8000/api/docs

# Frontend
cd frontend
npm install
npm run dev                                           # http://localhost:3000
```

Demo accounts (local only): `admin@example.com` / `Admin-demo-2026!`, `customer@example.com` / `Customer-demo-2026`.
Without SMTP configured, emails (OTP, reset links) are printed in the backend log.

Checks: `cd backend && pytest && ruff check .` · `cd frontend && npm run typecheck && npm run lint && npm run build`.

## Deploy

1. **Database:** Neon project, copy the *pooled* connection string.
2. **Redis:** a free Upstash database; copy its `rediss://` URL.
3. **Images:** a Cloudinary account (cloud name, API key, API secret).
4. **API on Render** (Web Service, root `backend`):
   - Build: `pip install -r requirements.txt`
   - Start: `alembic upgrade head && gunicorn app.main:app -k uvicorn.workers.UvicornWorker -w 2 -b 0.0.0.0:$PORT`
   - Env: everything in `backend/.env.example`, with `ENVIRONMENT=production`, `SECRET_KEY`, `DATABASE_URL`,
     `REDIS_URL`, `CORS_ORIGINS` and `FRONTEND_URL` (your Vercel URL), `TRUSTED_PROXY_COUNT=2`,
     `WHATSAPP_NUMBER` (country code, no `+`), SMTP and Cloudinary values.
5. **Create the owner account:** in the Render shell run `ADMIN_EMAIL=... ADMIN_PASSWORD='12+ chars' python -m scripts.create_admin`.
6. **Web on Vercel** (root `frontend`): set `API_ORIGIN` to the Render URL, deploy. Redeploy if you change it.
7. Optional: ping `/api/health` every 10 minutes (cron-job.org) so the free API does not sleep.

### Alternative: API on Vercel instead of Render

The API can run as a second Vercel project (Python runtime, Fluid compute), so it never goes to sleep.

1. New Vercel project from the same repo, **Root Directory `backend`**. Vercel finds `app.main:app` (see `pyproject.toml`);
   `.python-version` selects Python 3.13 and `vercel.json` sets the region (Singapore, close to Neon) and a 30 s limit.
2. Use Neon's **pooled** connection string (host contains `-pooler`) as `DATABASE_URL`. The app already turns off
   prepared statements for it and keeps a small connection pool on Vercel.
3. Same environment variables as Render, with `TRUSTED_PROXY_COUNT=1`. Gunicorn and the start command are not used.
4. Vercel does not run migrations. From your own computer, with Neon's **direct** (non-pooler) URL in `DATABASE_URL`:
   `alembic upgrade head`. Do this again whenever the database schema changes.
5. In the frontend project set `API_ORIGIN` to the API project's URL and redeploy.
6. Check the client IP: sign in once, then open **Admin → Activity**. The IP shown should be yours. If it shows a Vercel
   address, rate limits would be shared by everyone, so change `TRUSTED_PROXY_COUNT` before launch.

## Security

- Passwords: Argon2id, strength check, common-password and email-similarity rules; reset tokens are single-use and expire.
- Sessions: random ids stored in Redis, HttpOnly + Secure + SameSite cookies, revoked on password change/reset.
- CSRF protection on every state-changing request, strict CORS, same-origin API proxy.
- Rate limits (Redis, atomic Lua scripts) on login, OTP, reset, change-password, checkout and uploads.
- Roles enforced on the server; customers only ever see their own orders (no IDOR); admin actions are audit-logged.
- Prices and stock are always read from the database at checkout, never from the browser. Checkout is transactional
  with row locks and an idempotency key, so double clicks and retries cannot oversell or duplicate an order.
- Uploads: admin only, type and size checked, signed Cloudinary uploads. Strict Pydantic models reject unknown fields.
- Security headers (CSP, HSTS, frame denial, nosniff, referrer and permissions policies), request size limits,
  no stack traces in responses, account pages are never cached.

## Performance

- Server Components and ISR for the home page and catalog; images via Cloudinary CDN with responsive sizes and lazy loading.
- Redis cache for catalog reads, invalidated when an admin edits products; async DB access with connection pooling,
  indexed queries and pagination everywhere.
- Gunicorn with Uvicorn workers, GZip, self-hosted font, small client bundles (cart is a tiny store, no heavy libraries).
