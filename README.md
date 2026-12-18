# NEXUS SHOP

**LEVEL UP YOUR GAME.**

A full-stack digital gaming commerce platform: customer storefront, secure accounts, persistent cart, checkout, manual payment verification, digital fulfilment, an administration console and a separate Super Admin control room.

Built with Next.js 16 (App Router), TypeScript, React 19 and SQLite through Node's built-in `node:sqlite` driver. No external database service is required for local development, and the data layer is fully relational with migrations, foreign keys and constraints.

---

## What is included

### Customer storefront
- Homepage with configurable hero, featured categories, featured products, configurable promotional banners and honest trust information.
- Product catalog, category pages, special offers, search, filters and sorting.
- Product detail pages with platform, region, eligibility, delivery, billing, activation and refund information.
- Persistent cart for signed-in customers; guest cart cookie that merges into the account at sign-in.
- Server-recalculated checkout totals, coupon validation, tax configuration and order creation.
- Manual payment architecture with payment statuses, references, instructions, verification and transaction history.
- Customer account area: overview, orders, order detail, secure digital delivery, profile, password change, support tickets and notifications.
- Registration, login, logout, email verification, password reset, server-side sessions, hashed passwords and login lockout.
- Legal pages (terms, privacy, refunds) that render configurable store policy text.

### Administration (`/admin`)
- Live dashboard statistics and charts from actual database records.
- Product management with pricing, promotional price, availability, delivery type, encrypted digital stock, image upload and archive/restore.
- Category management.
- Order management: search/filter, payment approval/rejection, fulfilment status, encrypted manual delivery, automatic stock assignment, internal notes and recorded refunds.
- Customer management with order history, support history and suspension/reactivation (staff accounts are protected).
- Coupon management with percentage/fixed discounts, dates, usage limits, minimum order, category/product eligibility and active state.
- Payment queue.
- Support ticket management with customer/staff conversation, internal notes, assignment, priority and statuses.
- Sales reports: revenue, AOV, discounts, tax, refunds, category revenue, product performance and payment mix.
- Storefront settings: identity, contact details, social links, currency, tax, homepage content, payment instructions, policies and promotions.

### Super Admin (`/superadmin`)
- Separate control room with a distinct visual treatment.
- Store-wide revenue, orders, customers, administrators, products, payment statistics, admin activity and security events.
- Administrator creation, role assignment, suspension, reactivation and secure access-reset links.
- Role and permission management. The Super Admin role is locked to all permissions.
- Global settings: maintenance mode, website availability and payment-provider enablement rules.
- Financial overview.
- Immutable audit log with filtering and pagination.
- Security center: session lifetime, lockout policy, email-verification requirement, active session revocation and recent login/security events.
- System monitoring: database integrity, storage, migrations, record counts, email outbox, runtime and health checks.

### Security and authorization
- Password hashing with `scrypt` and per-password salts.
- Random opaque session tokens; only SHA-256 token hashes are stored in the database.
- `httpOnly`, `SameSite=Lax` cookies; `Secure` cookies in production.
- Server-side authorization on every protected page and server action.
- Role-based access control with permission checks in the backend, not just hidden navigation.
- Login failure tracking and configurable lockout.
- Prepared SQL statements throughout; dynamic SQL is limited to fixed sort clauses and parameterized filters.
- React output escaping and plain-text policy rendering to reduce XSS risk.
- Uploaded images are type/size restricted, given random filenames and served with `X-Content-Type-Options: nosniff`.
- Digital delivery payloads and digital stock are encrypted at rest with AES-256-GCM using `APP_SECRET`.
- Database triggers make `audit_logs` append-only: they cannot be updated or deleted even by an administrator.
- Super Admin-only routes and actions; a normal administrator cannot promote themselves.
- No raw card numbers, CVVs or payment credentials are accepted or stored by NEXUS SHOP.

---

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, Server Actions |
| Language | TypeScript |
| UI | React 19, custom CSS design system, Lucide icons |
| Fonts | Space Grotesk (display), Inter (body), Orbitron (gaming accents) via Fontsource |
| Database | SQLite via `node:sqlite` |
| Auth | Custom server-side session authentication |
| Validation | Zod + server-side manual checks |
| Charts | Reusable SVG/CSS chart components fed by database queries |
| Money | Integer minor units; TND defaults to 3 decimal places |

---

## Requirements

- Node.js **22.5 or newer** (this project uses the built-in `node:sqlite` module; Node 26 was used during development)
- npm
- A persistent disk for the SQLite database and uploaded images in production

---

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file
cp .env.example .env
```

Open `.env` and set at least:

```env
APP_SECRET=<long random value>
APP_URL=http://localhost:3000
DATABASE_PATH=data/nexus.db
UPLOAD_DIR=data/uploads
SETUP_TOKEN=<one-time setup token>
```

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

```bash
# 3. Initialize the database, apply migrations and seed the initial catalog
npm run db:init

# 4. Start the development server
npm run dev
```

Open <http://localhost:3000>.

### Create the first Super Admin

Choose one secure method.

**Option A — one-time setup screen**

1. Set `SETUP_TOKEN` in `.env`.
2. Open <http://localhost:3000/setup>.
3. Enter the setup token and create the Super Admin.
4. Remove `SETUP_TOKEN` from the environment after setup.

**Option B — CLI provisioning**

PowerShell:

```powershell
$env:SUPERADMIN_EMAIL="owner@example.com"
$env:SUPERADMIN_PASSWORD="a-long-unique-password"
$env:SUPERADMIN_NAME="Store Owner"
npm run create-superadmin
```

Bash:

```bash
SUPERADMIN_EMAIL=owner@example.com \
SUPERADMIN_PASSWORD='a-long-unique-password' \
SUPERADMIN_NAME='Store Owner' \
npm run create-superadmin
```

There is **no default production password**. A Super Admin can also create other administrators from `/superadmin/administrators`.

---

## Important URLs

| Area | URL |
| --- | --- |
| Storefront | `/` |
| Store / catalog | `/store` |
| Categories | `/categories` |
| Deals | `/deals` |
| Cart | `/cart` |
| Checkout | `/checkout` |
| Customer login/register | `/login`, `/register` |
| Customer account | `/account` |
| Initial setup | `/setup` |
| Admin login | `/admin/login` |
| Admin console | `/admin` |
| Super Admin login | `/superadmin/login` |
| Super Admin control room | `/superadmin` |
| Health endpoint | `/api/health` |

---

## Database

Migrations live in `db/migrations/`. Seed data lives in `db/seed.sql`.

The application applies pending migrations automatically on first database access and seeds core configuration only when the database has no store settings. You can also run:

```bash
npm run db:init       # apply migrations and seed
npm run db:reset -- --yes   # DEVELOPMENT ONLY: delete local DB and start fresh
```

The default database is `data/nexus.db`. SQLite foreign keys, WAL mode and a busy timeout are enabled.

### Backups

For a live SQLite database, use SQLite's backup mechanism or stop writes briefly and copy `data/nexus.db` together with the `-wal` and `-shm` files if present. Back up `data/uploads` as well.

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_SECRET` | Production: yes | Long random secret used for AES-256-GCM encryption of sensitive delivery/stock data. Never expose it to the browser. |
| `APP_URL` | Recommended | Canonical public URL used in emails and links. |
| `DATABASE_PATH` | Recommended | SQLite file path. Defaults to `data/nexus.db`. |
| `UPLOAD_DIR` | Recommended | Local image storage. Defaults to `data/uploads`. |
| `SETUP_TOKEN` | Setup only | One-time token for `/setup`. Remove after the Super Admin exists. |
| `SHOW_DEV_MAGIC_LINKS` | Development only | Set to `false` to hide development reset links. Ignored in production. |
| `DEMO_PASSWORD` | Demo seed only | Password for `npm run seed:demo`. Never use in production. |

Never commit `.env`. It is ignored by Git.

---

## Development demo data

Demo data is optional and clearly development-only:

```bash
DEMO_PASSWORD='DemoOnly!2026' npm run seed:demo
```

It creates a demo customer, a Store Admin and a demo coupon. The script refuses to run with `NODE_ENV=production`. Do not use demo data in a live store.

The store ships with the required initial product:

- **Fortnite Crew — 1 Month**
- **20 DT / TND**
- Category: Gaming Subscriptions
- Manual fulfilment by default
- No invented original price or discount

---

## Roles and permissions

Seeded roles:

- **Super Admin** — every permission, global settings, administrators, roles, security, audit.
- **Store Admin** — products, categories, orders, payments, customers, coupons, support, store settings and reports.
- **Order Manager** — orders, payment verification, customers and reports.
- **Product Manager** — products and categories.
- **Support Agent** — support tickets only (plus dashboard access).

Permissions are checked by the server for each protected action. The UI hides unavailable navigation as a convenience, but hiding is not the security boundary.

---

## Testing

Type checking:

```bash
npm run lint
```

Automated core tests:

```bash
npm test
```

The tests cover password hashing, money parsing, open-redirect rejection, coupon rules, append-only audit logs and encrypted delivery payloads.

Production build:

```bash
npm run build
```

Manual workflow checks used during development:

1. Register and sign in as a customer.
2. Browse a product and add it to the cart.
3. Apply a valid coupon; totals are recalculated by the server.
4. Complete checkout and find the order in **My Orders**.
5. Sign in as a different customer and confirm the first customer's order returns 404.
6. Create/edit/archive a product in the admin console.
7. Approve a payment, deliver an encrypted digital item and complete an order.
8. Sign in as a Support Agent and confirm `/admin/products` and `/superadmin` are denied by the backend.
9. Create an administrator from the Super Admin control room.
10. Inspect the audit trail after administrative actions.

---

## Payment, email and external integrations

NEXUS SHOP deliberately does **not** pretend integrations exist.

- **Payments:** A manual bank-transfer provider is seeded. Real bank/IBAN details must be added in Admin → Store settings. External card providers are not enabled or claimed. If a provider is added later, its credentials and server-side integration must be supplied before enablement.
- **Email:** Messages are queued in `email_outbox`. No email provider is configured, so production password-reset/verification emails need an email service integration. In development, magic links are shown to the developer and printed in the server console.
- **Images:** Local disk storage is implemented. For multi-instance deployments, replace it with an object-storage adapter.
- **Logo/artwork:** `public/brand/nexus-logo-transparent.png` is the NEXUS monogram used throughout the app (favicon, header, hero, auth pages, admin and footer). The master artwork is `tools/nexus-logo-source.png`, and `node tools/make-logo-assets.mjs` regenerates the transparent logo, the dark-background `public/brand/nexus-logo.jpg` and `src/app/icon.jpg` from it.
- **Social links/contact details:** Intentionally blank until the business supplies real accounts and contact information. They can be set in Store settings and appear in the footer when configured.

No real card data should ever be sent through this application's forms.

---

## Production deployment

NEXUS SHOP is designed for a Node.js host with a persistent filesystem (VPS, dedicated server, container with a volume).

1. Provision Node.js 22.5+ and a persistent directory.
2. Upload the project, run `npm ci`, and create a production `.env`.
3. Set a strong `APP_SECRET`, the real `APP_URL`, a persistent `DATABASE_PATH` and `UPLOAD_DIR`.
4. Run `npm run db:init`.
5. Provision the Super Admin via `/setup` or the CLI, then remove `SETUP_TOKEN`.
6. Run `npm run build`.
7. Start with `npm start` behind a reverse proxy (Nginx/Caddy) and HTTPS.
8. Keep the process managed by systemd, PM2 or your container orchestrator.
9. Back up the database and uploads regularly.
10. Configure real payment/email providers before accepting live orders or relying on email delivery.

Serverless hosts with ephemeral filesystems are **not** suitable without replacing SQLite and local uploads with managed services.

Example systemd unit:

```ini
[Unit]
Description=NEXUS SHOP
After=network.target

[Service]
Type=simple
WorkingDirectory=/var/www/nexus-shop
EnvironmentFile=/var/www/nexus-shop/.env
ExecStart=/usr/bin/npm start
Restart=always

[Install]
WantedBy=multi-user.target
```

Do not expose the database file or upload directory directly through the web server. Only the application should serve `/media/*`.

---

## Project structure

```text
db/
  migrations/          SQL schema migrations
  seed.sql             Initial roles, categories, product, settings and promotion
scripts/               DB init/reset, Super Admin provisioning, development seed
src/
  app/                 Storefront, auth, account, admin, superadmin, media and API routes
  components/          Reusable storefront and dashboard UI
  lib/
    actions/           Server actions grouped by domain
    auth.ts            Sessions, user loading, guards
    cart.ts            Cart persistence and merge
    coupons.ts         Server-side coupon rules
    db.ts              SQLite connection, migrations and helpers
    password.ts        scrypt hashing + AES-GCM encryption
    permissions.ts     Permission catalog
    settings.ts        Store configuration
    validation.ts      Zod schemas and form helpers
public/
  brand/               NEXUS monogram
  products/            Initial product artwork
data/                  Local SQLite database and uploads (ignored by Git)
tests/                 Core automated tests
```

---

## License and ownership

This is a custom application built for NEXUS SHOP. Third-party trademarks and game artwork belong to their respective owners. NEXUS SHOP is an independent retailer and is not affiliated with Epic Games, Fortnite, PlayStation, Xbox or other publishers unless explicitly stated in writing.
