# Architecture

1. [Database schema (ERD)](#1-database-schema-erd)
2. [Scaling plan: 10 outlets, 100,000 transactions / month](#2-scaling-plan-10-outlets-100000-transactions--month)
3. [Evolving into microservices](#3-evolving-into-microservices)
4. [Offline POS mode](#4-offline-pos-mode)

Current system for reference: one Express API (layered: routes → controllers → services → repositories), one PostgreSQL database, a React SPA. See the [README](../README.md#architecture).

---

## 1. Database schema (ERD)

```mermaid
erDiagram
  outlets ||--o{ outlet_menu_items : "sells"
  menu_items ||--o{ outlet_menu_items : "assigned as"
  outlet_menu_items ||--o| inventory : "stock of"
  outlets ||--o| outlet_receipt_sequences : "counter"
  outlets ||--o{ sales : "makes"
  sales ||--|{ sale_items : "has lines"
  menu_items ||--o{ sale_items : "sold as"

  outlets {
    serial id PK
    varchar code UK "receipt prefix, e.g. DHK-GUL"
    varchar name
    text address
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }

  menu_items {
    serial id PK
    varchar sku UK
    varchar name
    text description
    varchar category "indexed"
    numeric base_price "CHECK >= 0"
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }

  outlet_menu_items {
    serial id PK
    int outlet_id FK "UNIQUE(outlet_id, menu_item_id)"
    int menu_item_id FK "indexed"
    numeric price_override "NULL = use base_price"
    boolean is_available
    timestamptz created_at
    timestamptz updated_at
  }

  inventory {
    int outlet_id PK "FK (outlet_id, menu_item_id) -> outlet_menu_items"
    int menu_item_id PK
    int quantity "CHECK >= 0"
    timestamptz updated_at
  }

  outlet_receipt_sequences {
    int outlet_id PK "FK -> outlets"
    int last_number
  }

  sales {
    bigserial id PK
    int outlet_id FK "ON DELETE RESTRICT"
    int receipt_no "UNIQUE(outlet_id, receipt_no)"
    numeric total_amount
    timestamptz created_at "INDEX(outlet_id, created_at DESC)"
  }

  sale_items {
    bigserial id PK
    bigint sale_id FK
    int menu_item_id FK "indexed, ON DELETE RESTRICT"
    varchar item_name "snapshot"
    int quantity "CHECK > 0"
    numeric unit_price "snapshot"
    numeric line_total "GENERATED quantity * unit_price"
  }
```

### Relationships in plain words

| Relationship | Meaning | On delete |
|---|---|---|
| outlets 1 — N outlet_menu_items N — 1 menu_items | Many-to-many "outlet sells item", carrying the outlet's price override and availability | cascade (removing an outlet/item removes its assignments) |
| outlet_menu_items 1 — 0..1 inventory | Stock exists only for an assigned item (composite FK) | cascade (unassign removes stock) |
| outlets 1 — 0..1 outlet_receipt_sequences | Per-outlet receipt counter, created by the first sale | cascade |
| outlets 1 — N sales | Receipts of an outlet | **restrict**: an outlet with sales can't be deleted |
| sales 1 — N sale_items | Receipt lines | cascade |
| menu_items 1 — N sale_items | What was sold | **restrict**: a sold item can't be deleted, only deactivated |

### Rules enforced by the database (not only by code)

- Stock can never go below zero: `CHECK (quantity >= 0)`.
- A receipt number can never repeat within an outlet: `UNIQUE (outlet_id, receipt_no)`.
- Stock can't exist for an item the outlet doesn't sell: composite FK to `outlet_menu_items`.
- An item can be assigned to an outlet only once: `UNIQUE (outlet_id, menu_item_id)`.
- Prices and quantities are non-negative; a sale line has quantity > 0.
- Financial history can't be deleted by accident: `RESTRICT` on sales and sold items.

---

## 2. Scaling plan: 10 outlets, 100,000 transactions / month

### Sizing the problem first

| Metric | Estimate |
|---|---|
| Sales per month | 100,000 |
| Sales per day | ~3,300 (≈ 330 per outlet) |
| Average rate (12-hour trading day) | ~0.08 sales / second |
| Lunch / dinner peak (≈ 5–10× average) | ~1 sale / second across all outlets |
| Sale lines (avg ~4 per sale) | ~400,000 rows / month, ~5 million / year |
| Storage incl. indexes | roughly 1–2 GB / year |

**Conclusion:** this is a modest load. One properly indexed PostgreSQL instance handles hundreds of such transactions per second. The current design already works at this scale; the plan below is about **reliability, keeping reports fast as history grows, and operability**, and about being ready for the next order of magnitude.

What could become a bottleneck, and when:

| Concern | Why | When it matters |
|---|---|---|
| Per-outlet receipt counter lock | All sales of one outlet serialize on its counter row for a few milliseconds | Only at hundreds of sales/second *per outlet*: far away |
| Reports scanning `sales` / `sale_items` | Aggregates read all rows in the date range | All-time reports once there are millions of rows |
| Connection count | Each API instance holds a pool of 10 | Many API instances or serverless functions |
| Single database | Single point of failure | From day one in production |

### 2.1 Database scaling strategies

In the order I would apply them:

1. **Managed Postgres with high availability.** Automated daily backups + point-in-time recovery (restore to any second), and a standby replica that takes over automatically. This is the first priority because losing sales data is worse than being slow.
2. **Connection pooling.** PgBouncer (transaction mode) between API instances and Postgres, so adding API instances doesn't multiply database connections.
3. **Read replica for reporting.** HQ reports and sales history read from a replica; the primary only handles writes and the sale transaction. Reports then can never slow down a cashier. A few seconds of replication lag is acceptable for dashboards.
4. **Keep indexes matched to queries.** Already in place: `(outlet_id, created_at DESC)` on sales, `menu_item_id` on sale lines. Watch `pg_stat_statements` for slow queries and add indexes only for measured needs.
5. **Partition by time.** When `sales` / `sale_items` reach tens of millions of rows, partition them by month (`PARTITION BY RANGE (created_at)`). Queries for "this month" touch one small partition; old partitions can be moved to cheaper storage or archived, and dropping old data is instant.
6. **Archive cold data.** Sales older than the legal retention window for live queries go to a data warehouse / object storage (e.g. Parquet in S3) and leave the OLTP database small.

Not needed at this scale: sharding. If it ever is, `outlet_id` is the natural shard key, because every write (stock, receipt, sale) belongs to exactly one outlet.

### 2.2 Reporting performance

Today reports aggregate raw sales on every request. That's correct and fast now, but its cost grows with history. Evolution:

1. **Pre-aggregated summary tables**, updated in the same transaction as the sale (or by a job every minute):

   ```sql
   daily_outlet_sales (outlet_id, sale_date, sale_count, revenue)          PK (outlet_id, sale_date)
   daily_item_sales   (outlet_id, sale_date, menu_item_id, qty, revenue)   PK (outlet_id, sale_date, menu_item_id)
   ```

   "Revenue by outlet this year" then sums ~3,650 rows instead of ~1.2 million sales. Top-5 items reads the item summary. Today's figures can combine the summary with a small live query for the current day.

2. **Caching.** HQ dashboards don't need second-level freshness; cache report responses for 30–60 seconds (in-memory or Redis), keyed by query parameters.
3. **Run reports on the read replica** (above), never on the primary.
4. **Analytics workload goes to a warehouse.** For ad-hoc analysis (trends, cohorts, forecasting) stream sales into a columnar store (BigQuery / ClickHouse / Redshift) via change data capture. The POS database stays an OLTP system.
5. **Async exports.** Large CSV/PDF exports run as background jobs and notify when ready instead of holding an HTTP request open.

### 2.3 Infrastructure

| Area | Now | At scale |
|---|---|---|
| API | 1 instance (free tier, sleeps) | ≥ 2 always-on instances behind a load balancer, across availability zones; autoscale on CPU / latency. The API is stateless, so this needs no code change. |
| Client | Static site on Render | CDN (already effectively a CDN), hashed assets cached for a year |
| Database | Single managed instance | HA primary + standby, read replica, PgBouncer, PITR backups |
| Deploys | Render auto-deploy from `main` | CI pipeline: lint, tests, build image, run migrations, rolling deploy with health checks, quick rollback |
| Observability | Request logs (morgan) | Structured JSON logs with request id, metrics (latency, error rate, sales/minute, lock wait time), tracing, alerts on error spikes / DB CPU / replication lag |
| Security | CORS + helmet | Authentication + roles (HQ vs. outlet staff scoped to their outlet), rate limiting, secrets manager, audit log of price and stock changes |
| Environments | Production only | Separate staging with production-like data for testing migrations |

### 2.4 Architectural evolution

Staged, so each step is justified by a real need:

1. **Now — layered monolith.** Simple to build, test and deploy. Correctness comes from database transactions.
2. **Modular monolith.** Same deployable, but code organized by business module (catalog, inventory, sales, reporting, sync) with explicit interfaces between them and no reaching into another module's tables. This is the step that makes later splitting cheap.
3. **Events inside the monolith.** When a sale commits, write a `SaleCompleted` event into an `outbox` table in the same transaction. A worker publishes it. Summary tables, notifications and the warehouse feed consume events instead of being called inline.
4. **Extract services where load or team boundaries demand it** (next section). Reporting and offline sync are the first candidates.

---

## 3. Evolving into microservices

### Candidate services

```mermaid
flowchart TB
  subgraph Clients
    HQW[HQ web app]
    POST[POS terminals]
    KDS[Kitchen displays]
  end

  GW[API gateway<br/>auth, routing, rate limits]
  HQW & POST --> GW

  GW --> CAT[Catalog service<br/>master menu, outlet assignment, prices]
  GW --> INV[Inventory service<br/>stock per outlet]
  GW --> SAL[Sales service<br/>orders, receipts, payments]
  GW --> REP[Reporting service<br/>read models, dashboards]
  GW --> SYNC[Sync service<br/>offline terminal sync]
  GW --> IAM[Identity service<br/>users, roles, outlet scope]

  CAT --> CATDB[(catalog db)]
  INV --> INVDB[(inventory db)]
  SAL --> SALDB[(sales db)]
  REP --> REPDB[(reporting db / warehouse)]

  BUS{{Event bus<br/>Kafka / RabbitMQ}}
  CAT -- MenuItemChanged, PriceChanged --> BUS
  SAL -- SaleCompleted --> BUS
  INV -- StockLow --> BUS
  BUS --> REP
  BUS --> INV
  BUS --> SYNC
```

| Service | Owns | Why separate |
|---|---|---|
| **Catalog** | `menu_items`, `outlet_menu_items` (prices, availability) | Changed rarely by HQ, read constantly by every terminal → cache heavily / serve from CDN. Different change rhythm from sales. |
| **Sales** | `sales`, `sale_items`, receipt counters, later payments / refunds | The critical write path. Must stay fast and available; scaled and deployed carefully. |
| **Inventory** | `inventory`, stock movements, later recipes / suppliers / purchase orders | Grows into its own domain (ingredients, transfers between outlets, wastage). |
| **Reporting** | Denormalized read models built from events | Read-heavy, different storage needs (columnar), must never slow down sales. Easiest and most valuable first extraction. |
| **Identity** | Users, roles, outlet scoping | Cross-cutting; standard to separate. |
| **Sync** | Terminal registration, offline batch upload, menu downloads | Different traffic pattern (bursty batches after reconnect), see section 4. |

### The hard part: sale + stock consistency

Today a sale and its stock deductions are **one ACID transaction**: either both happen or neither. Split into Sales and Inventory services with separate databases, that guarantee is gone. Options:

1. **Keep sale and stock together.** Inventory reservation stays inside the Sales service's database for the sale path; the Inventory service owns everything else (deliveries, counts, recipes) and receives `SaleCompleted` events. Simplest and keeps strong consistency where it matters. **This is what I would do first.**
2. **Saga.** Sales asks Inventory to *reserve* stock → on success creates the sale → confirms the reservation; on failure releases it (compensating action). Correct, but more moving parts, more failure modes and harder to debug.
3. **Accept eventual consistency.** Record the sale, deduct stock asynchronously, flag negative stock for review. This is in fact how offline mode must work anyway (section 4).

Supporting patterns: **transactional outbox** (events written in the same DB transaction as the change, so an event is never lost or sent for a rolled-back change), **idempotent consumers** (each event has an id; processing it twice has no effect), and **database per service** (no service reads another's tables).

### When it's worth it

Microservices trade code simplicity for operational complexity: network failures, distributed tracing, versioned APIs, many deployments. For one company with 10 outlets a **modular monolith is the right choice**. Split when there is a concrete driver: separate teams stepping on each other, a component with very different scaling needs (reporting), or a component that must stay up when others fail (sales / sync).

---

## 4. Offline POS mode

Goal: an outlet keeps selling when its internet connection drops, the kitchen keeps receiving orders, and everything reaches HQ correctly when the connection returns.

### 4.1 Topology: an outlet-local hub

```mermaid
flowchart LR
  subgraph Outlet["Outlet LAN (works with no internet)"]
    P1[POS terminal 1<br/>local DB + outbox]
    P2[POS terminal 2<br/>local DB + outbox]
    HUB[Outlet hub<br/>small always-on box or a designated terminal<br/>local DB, message broker, sync agent]
    K1[KDS - kitchen]
    K2[KDS - bar]
    PR[Receipt / kitchen printers]
    P1 <-->|WebSocket / MQTT| HUB
    P2 <-->|WebSocket / MQTT| HUB
    HUB <-->|WebSocket / MQTT| K1
    HUB <-->|WebSocket / MQTT| K2
    HUB --> PR
  end
  HUB <-.->|HTTPS when online<br/>sync up: sales, stock moves<br/>sync down: menu, prices| HQ[(HQ cloud API)]
```

Key decision: **POS ↔ KDS traffic never goes through the cloud.** Terminals and kitchen screens talk over the outlet's local network through the hub. Losing the internet then affects only HQ sync, not service in the restaurant.

### 4.2 Selling offline (each terminal)

Each POS terminal stores everything it needs locally (SQLite in a native/Electron app, IndexedDB in a PWA):

- **Menu, prices and availability** for its outlet, downloaded while online, with a `menu_version`.
- **Local stock view**, decremented on each local sale.
- **Outbox**: every sale is written locally first, in a local transaction, then queued for upload.

Every sale gets identifiers that don't need the server:

| Field | Example | Purpose |
|---|---|---|
| `client_sale_id` | UUID v7 | Globally unique, generated on the device. Used as the **idempotency key**: uploading the same sale twice creates it once. |
| `terminal_id` | `DHK-GUL-T2` | Registered device |
| Local receipt number | `DHK-GUL-T2-000187` | Per-terminal sequence, so two offline terminals can never produce the same number |
| `created_at` (device time) + `menu_version` | | When it really happened and which prices were used |

Receipt numbering online stays per outlet (`DHK-GUL-000042`). Offline receipts carry the terminal segment so they stay unique without coordination; this is the standard trade-off and is legal as long as the numbering is sequential and gap-free per terminal. (Alternative: HQ pre-allocates each terminal a block of numbers, e.g. 5001–6000, while online.)

### 4.3 Syncing to HQ when the connection returns

1. The hub (or terminal) detects connectivity (health-check ping with backoff).
2. **Upload** queued sales in order, in batches: `POST /sync/sales` with `[{ client_sale_id, terminal_id, local_receipt_no, created_at, menu_version, lines: [{ menu_item_id, quantity, unit_price }] }]`.
3. The server inserts each sale **idempotently**: `INSERT ... ON CONFLICT (client_sale_id) DO NOTHING`, and replies per sale (`created` / `duplicate` / `rejected` + reason). The terminal marks acknowledged sales as synced; anything unacknowledged is retried. A dropped connection mid-batch is therefore harmless.
4. **Download** what changed while offline: new menu / prices (`GET /sync/menu?since=<version>`), stock adjustments made by HQ.

Conflict rules — offline sales are **facts that already happened** (the customer paid and ate):

| Conflict | Resolution |
|---|---|
| Stock at HQ is lower than what was sold offline | Accept the sale anyway (the online `quantity >= 0` rule is relaxed for the sync path). Record the deduction as a stock movement and raise a **negative-stock / reconciliation alert** for the manager. Inventory becomes a ledger of movements, not a single overwritten number. |
| Price changed at HQ while the outlet was offline | Keep the price the customer was charged (`unit_price` from the device). The `menu_version` on the sale shows which price list applied. |
| Item deactivated at HQ while offline | Accept, flag for review. |
| Same sale uploaded twice | Idempotency key → stored once. |
| Device clock wrong | Store both device time and server receive time; reports use device time, with server time for auditing. |

### 4.4 Keeping POS and KDS working together offline

- **Local message broker on the hub** (MQTT, or a WebSocket server) with topics per station: `outlet/DHK-GUL/kds/kitchen`, `.../kds/bar`. The POS publishes an order; each KDS subscribes to its station.
- **Order lifecycle events** flow both ways over the LAN: `OrderPlaced` (POS → KDS), `Preparing`, `Ready` (KDS → POS, so the cashier can call the order), `Served`.
- **Delivery guarantees:** messages carry an `order_id` and sequence number; the broker persists messages until the KDS **acknowledges**, so a KDS that reboots receives what it missed (MQTT QoS 1 / persistent sessions). Duplicates are ignored by `order_id`.
- **Discovery without internet:** the hub has a fixed LAN IP or is found via mDNS; terminals and screens reconnect automatically.
- **Hub failure:** POS terminals fall back to printing kitchen tickets directly on the kitchen printer, and keep queueing sales locally. A second terminal can be promoted to hub if needed.
- **Hub holds the outlet's source of truth while offline**: the merged local view of all terminals' sales and stock for that outlet, and it is the single agent that syncs to HQ, so HQ receives one ordered stream per outlet.

### 4.5 What changes in the current backend to support this

| Change | Reason |
|---|---|
| Add `client_sale_id UUID UNIQUE`, `terminal_id`, `device_created_at`, `menu_version` to `sales` | Idempotent upload, auditing |
| `POST /sync/sales` batch endpoint returning per-sale results | Efficient, retry-safe upload |
| `GET /sync/menu?since=` with a `menu_version` counter bumped on every catalog change | Incremental menu download |
| `stock_movements` ledger (sale, delivery, waste, count, sync-correction) next to the `inventory` balance | Reconciliation and negative-stock alerts |
| Terminal registration + per-device credentials | Know and trust which device sent what |

The online path (current code) stays exactly as it is: strict stock check and per-outlet receipt numbers in one transaction.
