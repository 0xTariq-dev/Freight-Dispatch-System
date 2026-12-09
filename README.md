# Global Express — Freight Dispatch System

> An Arabic-first freight operations platform with three role-based portals (staff, driver, and customer) in one deployment. It covers shipments, clients, inventory, receipts and refunds, bank-statement reconciliation, delivery proof, and audit history.

---

## Overview

Global Express gives a freight business one workspace for the whole shipment lifecycle: creating a shipment, assigning it to a driver, tracking pickup and delivery milestones, capturing proof of delivery, issuing receipts, handling returns and refunds, and reconciling payments against bank statements.

It runs three separate experiences from a single host, picked by URL path:

| Portal | Path | Who uses it |
| --- | --- | --- |
| Staff | `/` | Admins and staff roles (Operations, Finance, Read-only, custom roles) |
| Driver | `/driver` | Drivers, as an installable, offline-capable PWA (Progressive Web App, a website that installs like an app) |
| Customer | `/portal` | Customers tracking shipments and managing their shipment requests |

Authorization is enforced on the server by role and module permissions, not just by hiding things in the UI. The interface supports **Arabic (RTL) and English (LTR)**, plus **light and dark** themes.

## Key features

### Staff portal (`/`)
- **Shipments / deliveries:** create, edit, update status, and soft-cancel shipments (cancellation only while pending or in transit, and only when no receipt or return exists). Assign a driver from the shipment details.
- **Clients and inventory:** manage client records, items, and item categories.
- **Receipts, returns, and refunds:** issue one receipt per shipment, or a combined receipt for several shipments from the same client. Returns are recorded per shipment item line for the full remaining quantity. Only an admin can approve or reject the condition of a returned item, and refunds are based on approved returns.
- **Bank-statement reconciliation:** import CSV statements (up to 5 MB / 5,000 rows) with required `date`, `amount`, and `reference` columns, then confirm or dismiss suggested matches. Includes a Paymob transaction lookup.
- **Exception / SLA center:** one shared queue for overdue shipments, due-soon shipments, stalled milestones, and overdue return-condition approvals. Admins configure the SLA thresholds, staff can acknowledge exceptions, and exceptions clear automatically once their cause is gone.
- **Dashboard and reports:** dashboard statistics, revenue by month, status breakdown, pipeline, top clients, and Excel exports for deliveries and clients (ExcelJS).
- **Access control:** built-in roles (Admin, Operations, Finance, Read-only) plus custom roles with per-module permissions. Modules: dashboard, deliveries, clients, inventory, receipts, reports, reconciliation, audit, roles. Staff accounts can be created and edited by admins.
- **Audit history:** admin-only, paginated audit events.
- **Customer requests:** review customer account-access requests (admin) and customer shipment requests (returns, address or date changes, cancellations).

### Driver portal (`/driver`) — installable PWA
- Shows only the driver's assigned active shipments, with client contact details.
- Records pickup, delivery, and hub milestones with GPS. If GPS isn't available, the driver gives a reason.
- Submits proof of delivery: recipient name, a drawn or uploaded signature, and a delivery photo.
- Reports failed deliveries, which go to both the shipment timeline and the exception queue.
- **Offline mode:** queued milestone updates and proof files are stored in IndexedDB and encrypted with AES-GCM using a device-managed key (no driver-created PIN). They sync automatically when the connection returns.
- Install prompt, browser-specific install guidance, and a device-handoff / "end shift" flow.

### Customer portal (`/portal`)
- **Guest tracking:** enter a tracking number and verify with an email one-time code to see that one shipment's status and timeline.
- **Account access:** customers can request an account, which an admin must approve. Approved accounts sign in with a password or an email sign-in link. One account can be linked to several clients.
- **Shipment history:** up to 12 months, including receipt and refund status. Signature and photo proof are not shown to customers.
- **Requests:** submit return, address-change, delivery-date-change, and cancellation requests.
- Customer emails (one-time codes, sign-in links, notifications) are sent through the connected **Gmail API** via Replit's connectors SDK, using a notification outbox.

## Tech stack

| Layer | Technology |
| --- | --- |
| Monorepo | pnpm workspaces, TypeScript 5.9, Node.js 24 (Replit runtime) |
| Frontend | React 19, Vite 7, Wouter (routing), TanStack React Query and Table, Tailwind CSS 4, shadcn/Radix/ReUI components, Recharts, dnd-kit |
| PWA / offline | Web app manifest, service worker, IndexedDB, Web Crypto (AES-GCM), Geolocation API |
| API | Express 5, Zod 4 validation, Pino logging |
| Database | PostgreSQL (16 on Replit) with Drizzle ORM and Drizzle Kit |
| API contract | OpenAPI spec (`lib/api-spec/openapi.yaml`) → Orval-generated React Query hooks and Zod schemas |
| Auth | Replit Auth (OpenID Connect via `openid-client`) and username/password sign-in for staff. Customers have a separate session (email code, password, or email link) |
| File storage | Private Cloudflare R2 bucket (S3-compatible API) for proof media and retained bank statements |
| Email | Gmail API through `@replit/connectors-sdk` |
| Exports | ExcelJS |
| Testing | Node test runner (API security/portal-boundary tests), Playwright (browser/portal tests) |

## Architecture

```mermaid
flowchart LR
    subgraph Browser
      S["Staff portal<br/>/"]
      D["Driver PWA<br/>/driver<br/>(IndexedDB + AES-GCM offline vault)"]
      C["Customer portal<br/>/portal"]
    end
    S & D & C -- "/api/*" --> API["Express 5 API server<br/>host allowlist · portal boundary ·<br/>auth guard · module permissions"]
    API --> DB[("PostgreSQL<br/>Drizzle ORM")]
    API --> R2[("Private Cloudflare R2<br/>proof media, statements")]
    API --> GM["Gmail API<br/>(Replit connector)"]
    API --> OIDC["Replit Auth (OIDC)"]
    API -. optional .-> PM["Paymob lookup"]
```

**Key design points (from the code and `docs/`):**
- **One host, path-selected portals.** The portal is chosen by URL path, never by hostname. The API rejects requests from hosts that aren't on its connected-domain allowlist, and after that it limits which API paths each portal can reach.
- **Separate sessions.** Staff and drivers share one host-only staff session. Customer sign-in uses its own session, and customer API endpoints don't load the staff session.
- **Permission model.** Every protected API route maps to a module and an action (for example `receipts:refund` or `deliveries:approve`), checked server-side. Audit history and role/account management are admin-only.
- **Private files.** The browser never gets R2 credentials. Proof media and bank-statement originals are read and written only through authenticated API routes.
- **Idempotent driver syncs.** Milestones, proofs, and failure reports carry a `clientSubmissionId`, and repeating an assignment doesn't create a duplicate audit event.
- **Retention.** GPS coordinates on driver updates are staff-only and are purged after 30 days. Retained bank statements expire after 12 months.

## Screenshots

| Staff dashboard | Driver PWA | Customer portal |
| --- | --- | --- |
| _TODO_ | _TODO_ | _TODO_ |

## Getting started

### Prerequisites
- **Node.js 24**, the runtime in `.replit`.
- **pnpm**. The `preinstall` script blocks npm and yarn.
- **PostgreSQL**, reachable through `DATABASE_URL`.

### 1. Install
```bash
pnpm install
```

### 2. Configure environment variables
Only variable **names** are listed here. Set the values in Replit Secrets or a local env file, and never commit them.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | API, Drizzle Kit | PostgreSQL connection string (required) |
| `PORT` | API, web app | Listen port (required by both dev servers) |
| `BASE_PATH` | Web app | Base path for the frontend (required) |
| `SESSION_SECRET` | API | Secret read by customer-portal routes |
| `REPL_ID` | API | Replit Auth (OIDC) client ID |
| `ISSUER_URL` | API | OIDC issuer (defaults to `https://replit.com/oidc`) |
| `REPLIT_DEV_DOMAIN` | API | Dev domain used for trusted-origin and redirect checks |
| `PORTAL_CANONICAL_HOST` | API, web build | Canonical host for the driver offline-data cutover link |
| `GLOBAL_EXPRESS_PUBLIC_URL` | API | Public URL used in customer emails |
| `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_EMAIL` | API startup seed | On startup, creates an admin account when no admin exists and both the username and password are set (bcrypt-hashed password) |
| `CLOUDFLARE_R2_ACCOUNT_ID`, `CLOUDFLARE_R2_BUCKET`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | API | Private file storage (see `docs/cloudflare-r2-storage.md`) |
| `PAYMOB_API_KEY` | API | Paymob transaction lookup in reconciliation |
| `LOG_LEVEL` | API | Pino log level |

### 3. Create the database schema
```bash
pnpm --filter @workspace/db run push        # drizzle-kit push
# or, without confirmation prompts (dev only):
pnpm --filter @workspace/db run push-force
```
The API seeds the built-in access roles and default exception SLA rules when it starts.

### 4. Run
```bash
# API server (Replit maps it to local port 8080 under /api)
PORT=8080 pnpm --filter @workspace/api-server run dev

# Web app (Replit maps it to local port 26230 under /)
PORT=26230 BASE_PATH=/ pnpm --filter @workspace/freight-app run dev
```

### 5. Optional: synthetic demo data
```bash
pnpm --filter @workspace/scripts run seed:synthetic                                        # dry run, prints the plan
pnpm --filter @workspace/scripts run seed:synthetic -- --apply --period=recent --batch-id <id>
```
The script only writes when `--apply` is passed. Reusing the same batch ID is duplicate-safe.

### Other scripts
| Command | What it does |
| --- | --- |
| `pnpm run typecheck` | Typecheck all libs and artifacts |
| `pnpm run build` | Typecheck, then build all packages |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate API hooks and Zod schemas from the OpenAPI spec |
| `pnpm --filter @workspace/api-server run test:security` | API security and portal-boundary tests |
| `pnpm --filter @workspace/freight-app run test:e2e` | Playwright browser tests (portal landing, driver offline cutover) |

## Project structure

```text
.
├── artifacts/
│   ├── api-server/          # Express 5 API: routes/, lib/ (auth, access control, email, receipts…), tests/
│   ├── freight-app/         # React app: staff, driver (PWA), and customer portals; public/ has the PWA manifest and service worker
│   └── mockup-sandbox/      # Replit design/component preview
├── lib/
│   ├── api-spec/            # OpenAPI spec + Orval config (source of truth for API contracts)
│   ├── api-client-react/    # Generated React Query client
│   ├── api-zod/             # Generated Zod schemas
│   ├── db/                  # Drizzle schema (lib/db/src/schema) and DB connection
│   ├── cloudflare-r2/       # Private R2 storage helper
│   └── replit-auth-web/     # React auth hook for Replit Auth
├── scripts/                 # Synthetic data seeder, post-merge hook
├── docs/                    # production-readiness-remediation.md, cloudflare-r2-storage.md
└── replit.md                # Replit agent template (unfilled)
```

## API overview

All endpoints are served under `/api`.

| Area | Endpoints (prefix `/api`) | Access |
| --- | --- | --- |
| Health | `GET /healthz` | Public |
| Staff auth | `GET /login`, `GET /callback`, `GET /logout`, `GET /auth/user`, `POST /auth/local/login`, `POST /mobile-auth/logout` | Public / session |
| Customer portal | `/customer-portal/tracking/request-code`, `/tracking/verify-code`, `/access-requests`, `/auth/login`, `/auth/request-link`, `/auth/verify-link`, `/me`, `/shipments`, `/shipments/:id/requests`, `/requests` | Customer session / guest |
| Driver workspace | `GET /driver/workspace`, `POST /driver/shipments/:id/milestones`, `/proof`, `/failed-deliveries`; staff assignment: `GET /driver/eligible-users`, `POST /driver/assignments` | Driver or admin; assignment needs deliveries:manage |
| Deliveries | `/deliveries`, `/deliveries/:id`, `/deliveries/:id/status`, `/deliveries/:id/milestones`, `/deliveries/:id/proof`, `/deliveries/:id/returns` (+ `/:returnId/condition`, admin) | Module permissions |
| Receipts | `/receipts`, `/receipts/bulk`, `/receipts/:id/mark-paid`, `/receipts/:id/refunds` | receipts: issue / mark_paid / refund |
| Clients, inventory | `/clients`, `/items`, `/item-categories` | Module permissions |
| Reconciliation | `/reconciliation/summary`, `/transactions`, `/imports`, `/providers/paymob/lookup`, `/transactions/:id/confirm` / `dismiss` | reconciliation permissions |
| Exceptions | `GET /exceptions`, `POST /exceptions/:exceptionKey/acknowledge`, `GET/PUT /admin/exception-sla` | Staff; SLA config admin-only |
| Dashboard, reports | `/dashboard/*`, `/reports/deliveries-excel`, `/reports/clients-excel` | view permissions |
| Admin | `/admin/access-control`, `/admin/roles`, `/admin/users`, `/admin/customer-access-requests`, `/audit/events` | Admin only |

## Roadmap and known gaps

From [`docs/production-readiness-remediation.md`](docs/production-readiness-remediation.md):

- ✅ **Stage 1: permissions, audit history, and server-backed actions.** Done for local verification. A live published session and a production-scale audit benchmark weren't tested.
- 🟡 **Stage 2: safe, installable driver mode.** In progress. Device-managed offline vault, PWA install flow, and offline startup pass local and production-preview checks. Native installation on a physical device is unverified.
- 🟡 **Stage 3: financial imports and notifications.** In progress. The statement format is documented before import. Row-level CSV validation and routing demo-contact updates to in-app notifications are still open.
- 🟡 **Stage 4: portal organization and design alignment.** In progress. Path-based routing is implemented. Still open: the cross-portal design pass (themes, RTL/LTR, device sizes), separating customer routes from the staff auth request, consistent icon meanings, and independently verifying server-side portal boundaries.
- ⬜ **Stage 5: UI sweep and end-to-end readiness check.** Not started.

## License

The root `package.json` declares **MIT**, but there is no `LICENSE` file in the repo. See `artifacts/freight-app/THIRD_PARTY_NOTICES.md` for third-party component notices.
