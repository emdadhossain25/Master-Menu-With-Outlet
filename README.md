# Master Menu with Outlets — POS

A central HQ system for a company running several F&B outlets.

```
Single company → many outlets → HQ assigns menu → outlets make sales → HQ sees reports
```

- **HQ** creates master menu items, assigns them to outlets, overrides the price per outlet and watches revenue / top sellers.
- **Each outlet** sees only its own menu, keeps its own stock, and rings up sales with its own sequential receipt numbers.

## Live demo

| | URL |
|---|---|
| App | https://pos-client-6crj.onrender.com |
| API | https://pos-api-v26x.onrender.com/api/health |

> Free Render tier: the API sleeps after 15 minutes without traffic, so the **first request can take ~50 seconds**. Open the API link first, then the app.

Things to try: **POS → Gulshan Outlet**, add items, **Charge** → receipt `DHK-GUL-000001`. Then **Reports**. BBQ Chicken Pizza at Gulshan has only 3 in stock, so ordering 4 shows the "insufficient stock" error.

## Tech stack

| Layer | Choice |
|---|---|
| Database | PostgreSQL 16, raw SQL through `pg` (no ORM, so every query is visible and reviewable) |
| API | Node.js 24, Express 5, zod for validation |
| Client | React 19, Vite 8, react-router, plain CSS |
| Packaging | Dockerfile per app, docker-compose for the full stack |
| Hosting | Render (managed Postgres, Docker web service, static site) via `render.yaml` |

## Contents

- [Setup](#setup)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Database schema](#database-schema)
- [How correctness is guaranteed](#how-correctness-is-guaranteed)
- [API endpoints](#api-endpoints)
- [Deployment](#deployment)
- [Scaling strategy](#scaling-strategy)
- [Known limitations](#known-limitations)
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — ERD, scaling plan, microservices, offline POS/KDS

---

## Setup

### Option A — everything in Docker (quickest)

Needs Docker only.

```bash
git clone https://github.com/emdadhossain25/Master-Menu-With-Outlet.git
cd Master-Menu-With-Outlet

docker compose up -d --build                                          # db + api + client
docker compose run --rm -e ALLOW_SEED=true api node src/db/seed.js    # demo data (wipes the db!)
```

Open http://localhost:8080. The API is also on http://localhost:4000/api/health.

Migrations run automatically every time the API container starts.

```bash
docker compose logs -f api   # follow API logs
docker compose down          # stop (data is kept)
docker compose down -v       # stop and delete the data
```

### Option B — local development (hot reload)

Needs Node 22+ and Docker (for Postgres only).

```bash
docker compose up -d db              # Postgres on localhost:5433

cd server
cp .env.example .env
npm install
npm run db:setup                     # migrate + seed
npm run dev                          # API on :4000, restarts on file change

cd ../client                         # in a second terminal
npm install
npm run dev                          # app on :5173, /api is proxied to :4000
```

### Environment variables

API (`server/.env`, see `server/.env.example`):

| Variable | Example | Meaning |
|---|---|---|
| `NODE_ENV` | `development` | `production` hides internal error text and blocks seeding |
| `PORT` | `4000` | Port the API listens on (Render injects its own) |
| `DATABASE_URL` | `postgres://pos:pos@localhost:5433/pos_db` | Postgres connection string |
| `DATABASE_SSL` | `false` | `true` for hosted Postgres reached from outside its network |
| `CORS_ORIGIN` | `http://localhost:5173` | The client's origin allowed to call the API |
| `ALLOW_SEED` | `true` | Only needed to run the seed when `NODE_ENV=production` |

Client (`client/.env`, see `client/.env.example`):

| Variable | Meaning |
|---|---|
| `VITE_API_URL` | API base URL. Empty in dev (Vite proxy) and in Docker (nginx proxy). Set to the API's public URL on Render. Baked in at build time. |

---

## Project structure

```
.
├── docker-compose.yml        db + api + client
├── render.yaml               Render blueprint (infrastructure as code)
├── docs/ARCHITECTURE.md      ERD, scaling, microservices, offline mode
├── server/
│   ├── Dockerfile
│   └── src/
│       ├── server.js         starts HTTP server, graceful shutdown
│       ├── app.js            express app: middleware, routes, error handler
│       ├── config/env.js     all env vars read in ONE place
│       ├── routes/           URL + HTTP method → validation → controller
│       ├── validators/       zod schemas for params / query / body
│       ├── middlewares/      validate(), notFound, errorHandler
│       ├── controllers/      HTTP in/out only (req → service → res.json)
│       ├── services/         business rules, transactions
│       ├── repositories/     SQL only
│       ├── utils/            AppError, Postgres error helpers
│       └── db/
│           ├── pool.js       connection pool + withTransaction()
│           ├── migrate.js    runs migrations/*.sql once each
│           ├── migrations/   001_init_schema.sql
│           ├── seed.js
│           └── seeds/seed.sql
└── client/
    ├── Dockerfile            node build → nginx
    ├── nginx.conf            serves the SPA, proxies /api to the API
    └── src/
        ├── api/              http.js (fetch wrapper) + one function per endpoint
        ├── hooks/            useAsync (load data), useAction (mutations)
        ├── components/       Layout, ErrorMessage, Receipt, OutletHeader
        └── pages/            HQ: MenuItems, Outlets, OutletMenu, Reports
                              Outlet: PosOutletPicker, PosTill, PosSales, PosInventory
```

---

## Architecture

A **layered monolith**: one API process, one database, with strict layers inside.

```mermaid
flowchart LR
  subgraph Browser
    HQ[HQ screens]
    POS[Outlet POS screens]
  end
  HQ & POS -->|JSON over HTTPS| R

  subgraph API["Express API"]
    R[routes] --> V[validate - zod] --> C[controllers] --> S[services] --> Repo[repositories]
    E[error middleware]
  end
  Repo -->|SQL| DB[(PostgreSQL)]
  C -. throws .-> E
  S -. throws .-> E
```

| Layer | Knows about | Does NOT know about |
|---|---|---|
| **routes** | URLs, which validator + controller | business rules |
| **validators** | shape of input (types, ranges, unknown keys rejected) | the database |
| **controllers** | `req` / `res`, status codes | SQL, transactions |
| **services** | business rules, transactions, which repositories to call | HTTP |
| **repositories** | SQL | HTTP, business rules |

Why this split:

- **Each layer is testable on its own.** Services don't touch `req`/`res`; repositories take an optional `db` argument so a service can pass a transaction client.
- **One error path.** Validation errors, business errors (`AppError`), and Postgres constraint errors all end in `errorHandler`, which always returns `{ "error": { "message", "details?" } }`. Postgres codes are mapped: unique violation → 409, foreign key → 400, check → 400.
- **Config in one place.** Only `config/env.js` reads `process.env`; the API refuses to start without `DATABASE_URL`.

Microservices were deliberately **not** used: for one company and a handful of outlets they would add network calls, distributed transactions and deployment work with no benefit. How the system could split later is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#3-evolving-into-microservices).

---

## Database schema

Full ERD: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#1-database-schema-erd). Source: `server/src/db/migrations/001_init_schema.sql`.

| Table | Purpose | Key constraints |
|---|---|---|
| `outlets` | Branches | `code` unique (used as receipt prefix) |
| `menu_items` | HQ master menu with `base_price` | `sku` unique, `base_price >= 0` |
| `outlet_menu_items` | "Outlet X sells item Y", optional `price_override`, `is_available` | unique `(outlet_id, menu_item_id)` |
| `inventory` | Stock of one item at one outlet | PK `(outlet_id, menu_item_id)`, **`quantity >= 0`**, FK to the assignment (no stock for unassigned items) |
| `outlet_receipt_sequences` | One counter row per outlet | PK `outlet_id` |
| `sales` | One receipt | **unique `(outlet_id, receipt_no)`**, `ON DELETE RESTRICT` (financial history can't vanish) |
| `sale_items` | Receipt lines | `unit_price` and `item_name` are **snapshots**; `line_total` is a generated column |

Design decisions:

- **Effective price** = `COALESCE(price_override, base_price)`. `NULL` override means "follow HQ"; when HQ changes the base price, every outlet without an override follows automatically.
- **Money is `NUMERIC`, never float.** Totals are summed in SQL (`SUM(line_total)`), so there is no `0.1 + 0.2` drift.
- **Snapshots on sale lines.** Changing a price or renaming an item tomorrow does not change yesterday's receipts or revenue.
- **Constraints are the last line of defence.** Even if application code had a bug, Postgres rejects negative stock, duplicate receipt numbers, and stock rows for unassigned items.
- `TIMESTAMPTZ` everywhere; an `updated_at` trigger keeps modification times correct without app code.

Indexes (each matches a real query):

| Index | Serves |
|---|---|
| `uq_outlet_menu_item (outlet_id, menu_item_id)` | outlet menu lookup (leading column `outlet_id`) + uniqueness |
| `idx_outlet_menu_items_menu_item` | "which outlets sell item Y", FK checks when deleting items |
| `inventory` PK `(outlet_id, menu_item_id)` | stock lookup and the atomic stock UPDATE |
| `idx_sales_outlet_created (outlet_id, created_at DESC)` | sales history (newest first) and date-range reports |
| `uq_sales_outlet_receipt` | receipt lookup + uniqueness |
| `idx_sale_items_menu_item` | top-selling items aggregation |
| `idx_menu_items_category` | category filter on the master menu |

---

## How correctness is guaranteed

### Creating a sale (one database transaction)

`POST /api/outlets/:outletId/sales` → `services/sale.service.js`

1. **Normalize lines**: merge duplicate items, sort by `menu_item_id`.
2. **Outlet** must exist and be active.
3. **Menu check**: every item must be assigned to *this* outlet and sellable; read the outlet price and name to snapshot.
4. **Deduct stock**, one statement per line:
   ```sql
   UPDATE inventory SET quantity = quantity - $qty
   WHERE outlet_id = $1 AND menu_item_id = $2 AND quantity - $qty >= 0
   ```
   The check and the change are one atomic statement, and the row stays locked until COMMIT, so two cashiers can't both sell the last burger. If any line updates 0 rows, all short items are collected and the API answers **409** with `{ items: [{ name, requested, available }] }`, and everything rolls back.
5. **Receipt number**, taken **last**:
   ```sql
   INSERT INTO outlet_receipt_sequences (outlet_id, last_number) VALUES ($1, 1)
   ON CONFLICT (outlet_id) DO UPDATE SET last_number = outlet_receipt_sequences.last_number + 1
   RETURNING last_number
   ```
   This locks the outlet's counter row, so concurrent sales at the same outlet line up and get N, N+1, N+2. A rolled-back sale rolls back its increment too, so numbers have **no gaps**. Taking it last keeps that per-outlet lock as short as possible.
6. Insert the sale and all lines (one multi-row insert), compute the total in SQL, COMMIT.

Why not a Postgres `SEQUENCE`? Sequences are not rolled back (gaps on every failed sale) and we would need one per outlet.

**Deadlocks are avoided** because every sale locks inventory rows in the same order (sorted ids). Without it, sale A (burger → fries) and sale B (fries → burger) could wait on each other forever.

Verified with concurrent load during development: 90 simultaneous sales across 2 outlets, lines in opposite orders → unique, gapless receipt numbers, no deadlocks, exact stock. 20 parallel decrements on a stock of 3 → exactly 3 succeed, 17 get 409.

---

## API endpoints

Base path `/api`. JSON in, JSON out. Success: `{ "data": ..., "meta"?: ... }`. Error: `{ "error": { "message", "details"? } }`.

### Health
| Method | Path | |
|---|---|---|
| GET | `/health` | `{ status: "ok", time }` |

### Master menu (HQ)
| Method | Path | Notes |
|---|---|---|
| GET | `/menu-items` | `?search=&category=&isActive=true\|false&limit=50&offset=0` |
| POST | `/menu-items` | `{ sku, name, basePrice, category?, description?, isActive? }` |
| GET | `/menu-items/:id` | |
| PATCH | `/menu-items/:id` | any subset of the fields above |
| DELETE | `/menu-items/:id` | 409 if the item was ever sold (deactivate instead) |

### Outlets and assignment (HQ)
| Method | Path | Notes |
|---|---|---|
| GET | `/outlets` | |
| POST | `/outlets` | `{ code, name, address? }` — code `A-Z 0-9 -`, 2-20 chars |
| GET | `/outlets/:outletId` | |
| PATCH | `/outlets/:outletId` | `{ code?, name?, address?, isActive? }` (no delete: outlets have financial history) |
| POST | `/outlets/:outletId/menu-items` | assign: `{ menuItemId, priceOverride?, isAvailable?, initialStock? }` — creates the stock row in the same transaction |
| PATCH | `/outlets/:outletId/menu-items/:menuItemId` | `{ priceOverride?: number\|null, isAvailable? }` — `null` = back to base price |
| DELETE | `/outlets/:outletId/menu-items/:menuItemId` | unassign (stock row removed too) |

### Outlet menu (outlet)
| Method | Path | Notes |
|---|---|---|
| GET | `/outlets/:outletId/menu` | only items assigned to this outlet, with the effective `price` and `stock`. Default: only sellable items. `?includeUnavailable=true` for HQ |

### Inventory (outlet)
| Method | Path | Notes |
|---|---|---|
| GET | `/outlets/:outletId/inventory` | `?lowStock=5` → only items with ≤ 5 left |
| PUT | `/outlets/:outletId/inventory/:menuItemId` | `{ quantity }` — absolute, after a stock count |
| POST | `/outlets/:outletId/inventory/:menuItemId/adjust` | `{ delta }` — relative (+20 delivery, −2 waste); 409 if it would go negative |

### Sales (outlet)
| Method | Path | Notes |
|---|---|---|
| POST | `/outlets/:outletId/sales` | `{ items: [{ menuItemId, quantity }] }` (1-50 lines) → 201 with the receipt; 409 insufficient stock; 400 item not on menu / unavailable / outlet closed |
| GET | `/outlets/:outletId/sales` | newest first, `?from=&to=&limit=&offset=` |
| GET | `/outlets/:outletId/sales/:saleId` | receipt with lines |

### Reports (HQ)
| Method | Path | Notes |
|---|---|---|
| GET | `/reports/revenue` | per outlet: `saleCount`, `totalRevenue`, `averageSale`; outlets with no sales included as 0. `meta`: grand totals. `?from=&to=` |
| GET | `/reports/top-items` | top N items **per outlet** by quantity (ties by revenue). `?outletId=&limit=5&from=&to=` |

Dates: `from` inclusive, `to` exclusive, ISO 8601 (`2026-11-01` or full timestamp).

Example:

```bash
curl -X POST https://pos-api-v26x.onrender.com/api/outlets/1/sales \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"menuItemId":1,"quantity":2},{"menuItemId":5,"quantity":1}]}'
```
```json
{
  "data": {
    "id": 1, "outletId": 1, "outletCode": "DHK-GUL",
    "receiptNo": 1, "receiptNumber": "DHK-GUL-000001",
    "totalAmount": 1160, "createdAt": "2026-11-29T15:14:55.123Z",
    "items": [
      { "menuItemId": 1, "name": "Classic Beef Burger", "quantity": 2, "unitPrice": 490, "lineTotal": 980 },
      { "menuItemId": 5, "name": "French Fries", "quantity": 1, "unitPrice": 180, "lineTotal": 180 }
    ]
  }
}
```

---

## Deployment

Deployed on Render from `render.yaml` (Dashboard → New → Blueprint):

| Resource | Type | Notes |
|---|---|---|
| `pos-db` | Managed PostgreSQL 16 | Singapore region |
| `pos-api` | Docker web service from `server/Dockerfile` | health check `/api/health`; migrations run on start; connects to the DB over Render's private network |
| `pos-client` | Static site | `npm run build`, SPA rewrite to `index.html`, long cache for hashed assets |

`CORS_ORIGIN` (API) and `VITE_API_URL` (client) are set in the dashboard, not in git. The demo data was loaded once from a laptop with the database's external URL:

```bash
cd server
DATABASE_URL='<external url>' DATABASE_SSL=true NODE_ENV=production ALLOW_SEED=true npm run db:seed
```

---

## Scaling strategy

Summary — the full plan is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#2-scaling-plan-10-outlets-100000-transactions--month).

100,000 transactions/month across 10 outlets is about **3,300 sales a day**, a few per second at the lunch peak. A single well-indexed Postgres handles that comfortably, so the plan is about reliability and keeping reports fast as history grows, not about raw throughput:

1. **Database**: managed Postgres with backups and point-in-time recovery, connection pooling (PgBouncer), then a **read replica** for reports. Partition `sales` / `sale_items` by month once history reaches tens of millions of rows.
2. **Reporting**: pre-aggregated `daily_outlet_sales` / `daily_item_sales` tables updated incrementally, so dashboards read a few hundred rows instead of scanning all sales. Short-lived cache for HQ dashboards.
3. **Infrastructure**: 2+ stateless API instances behind a load balancer, CDN for the client, centralized logs, metrics and alerts.
4. **Architecture**: modular monolith first; pull out reporting (read side) and an offline-sync service when needed.

---

## Known limitations

Out of scope for the assessment, and what I would add next:

- **No authentication or roles.** In production: login, an HQ role vs. outlet-staff role, and outlet staff restricted to their own `outletId` on every route.
- **No automated test suite.** Concurrency was verified with load scripts during development; next step is integration tests (Jest/Vitest + Supertest against a throwaway Postgres) for the sale transaction and reports.
- **No refunds / voids, payments, taxes or discounts.** A refund would be a new negative sale referencing the original, never an edit.
- **Stock is per menu item**, not per ingredient/recipe.
- **Free hosting tier**: cold starts, and the free database expires after about 30 days.
