-- 001_init_schema.sql
-- Whole schema for the POS: HQ master menu, per-outlet assignment + price,
-- per-outlet inventory, sales with per-outlet sequential receipt numbers.
--
-- Money is NUMERIC(10,2) / NUMERIC(12,2), never FLOAT (float can't store 0.10 exactly).
-- Timestamps are TIMESTAMPTZ so outlets in different timezones still sort correctly.

-- keeps updated_at fresh on every UPDATE, so the app code never has to remember it
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- outlets: each physical branch of the company
-- ---------------------------------------------------------------------------
CREATE TABLE outlets (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(20)  NOT NULL UNIQUE,      -- short code, used as receipt prefix e.g. "DHK01"
  name        VARCHAR(120) NOT NULL,
  address     TEXT,
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_outlets_updated_at
  BEFORE UPDATE ON outlets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- menu_items: HQ master menu. base_price is the default price everywhere.
-- ---------------------------------------------------------------------------
CREATE TABLE menu_items (
  id          SERIAL PRIMARY KEY,
  sku         VARCHAR(40)   NOT NULL UNIQUE,
  name        VARCHAR(120)  NOT NULL,
  description TEXT,
  category    VARCHAR(60),
  base_price  NUMERIC(10,2) NOT NULL CHECK (base_price >= 0),
  is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_menu_items_category ON menu_items (category);

CREATE TRIGGER trg_menu_items_updated_at
  BEFORE UPDATE ON menu_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- outlet_menu_items: which master items an outlet sells (the "assignment").
-- price_override NULL  => outlet uses menu_items.base_price
-- price_override set   => outlet's own price
-- effective price = COALESCE(price_override, base_price)
-- ---------------------------------------------------------------------------
CREATE TABLE outlet_menu_items (
  id              SERIAL PRIMARY KEY,
  outlet_id       INTEGER       NOT NULL REFERENCES outlets(id)    ON DELETE CASCADE,
  menu_item_id    INTEGER       NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  price_override  NUMERIC(10,2) CHECK (price_override >= 0),
  is_available    BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  -- an item can be assigned to the same outlet only once.
  -- this unique index also serves "get menu for outlet X" (outlet_id is the leading column)
  CONSTRAINT uq_outlet_menu_item UNIQUE (outlet_id, menu_item_id)
);

-- reverse lookup: "which outlets sell item Y" (and FK index for deletes on menu_items)
CREATE INDEX idx_outlet_menu_items_menu_item ON outlet_menu_items (menu_item_id);

CREATE TRIGGER trg_outlet_menu_items_updated_at
  BEFORE UPDATE ON outlet_menu_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- inventory: stock of one item at one outlet.
-- The composite FK to outlet_menu_items means you can only hold stock
-- for an item that is actually assigned to that outlet.
-- CHECK (quantity >= 0) is the last line of defence against negative stock:
-- even if the app has a bug, Postgres will reject the UPDATE.
-- ---------------------------------------------------------------------------
CREATE TABLE inventory (
  outlet_id     INTEGER     NOT NULL,
  menu_item_id  INTEGER     NOT NULL,
  quantity      INTEGER     NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (outlet_id, menu_item_id),
  CONSTRAINT fk_inventory_assignment
    FOREIGN KEY (outlet_id, menu_item_id)
    REFERENCES outlet_menu_items (outlet_id, menu_item_id)
    ON DELETE CASCADE
);

CREATE TRIGGER trg_inventory_updated_at
  BEFORE UPDATE ON inventory
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- outlet_receipt_sequences: one counter row per outlet.
-- A sale does:  UPDATE ... SET last_number = last_number + 1 RETURNING last_number
-- inside the same transaction. The UPDATE takes a row lock, so two concurrent
-- sales at the same outlet queue up and get N and N+1 - never the same number.
-- If the sale fails and rolls back, the increment rolls back too => no gaps.
-- (A Postgres SEQUENCE would NOT work here: sequences are not rolled back,
--  and we'd need one sequence per outlet.)
-- ---------------------------------------------------------------------------
CREATE TABLE outlet_receipt_sequences (
  outlet_id    INTEGER PRIMARY KEY REFERENCES outlets(id) ON DELETE CASCADE,
  last_number  INTEGER NOT NULL DEFAULT 0 CHECK (last_number >= 0)
);

-- ---------------------------------------------------------------------------
-- sales: one receipt. Outlets with sales can't be deleted (RESTRICT) -
-- financial history must never disappear.
-- ---------------------------------------------------------------------------
CREATE TABLE sales (
  id            BIGSERIAL PRIMARY KEY,
  outlet_id     INTEGER       NOT NULL REFERENCES outlets(id) ON DELETE RESTRICT,
  receipt_no    INTEGER       NOT NULL CHECK (receipt_no > 0),
  total_amount  NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  -- safety net: even if the counter logic were wrong, a duplicate receipt is impossible
  CONSTRAINT uq_sales_outlet_receipt UNIQUE (outlet_id, receipt_no)
);

-- reports filter by outlet and date range, and the sales list is "latest first"
CREATE INDEX idx_sales_outlet_created ON sales (outlet_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- sale_items: lines of a receipt.
-- unit_price is a SNAPSHOT of the price at the time of sale. If HQ changes
-- the price tomorrow, yesterday's receipts must not change.
-- ---------------------------------------------------------------------------
CREATE TABLE sale_items (
  id            BIGSERIAL PRIMARY KEY,
  sale_id       BIGINT        NOT NULL REFERENCES sales(id)      ON DELETE CASCADE,
  menu_item_id  INTEGER       NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  item_name     VARCHAR(120)  NOT NULL,   -- snapshot too, for the same reason
  quantity      INTEGER       NOT NULL CHECK (quantity > 0),
  unit_price    NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  line_total    NUMERIC(12,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  CONSTRAINT uq_sale_items_sale_item UNIQUE (sale_id, menu_item_id)
);

-- "top selling items" groups by menu_item_id
CREATE INDEX idx_sale_items_menu_item ON sale_items (menu_item_id);
