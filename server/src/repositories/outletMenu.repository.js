import pool from '../db/pool.js';
import { buildSetClause } from './sqlHelpers.js';

// outlet_menu_items = "item X is sold at outlet Y, at this price"

const ASSIGNMENT_COLUMNS = `
  outlet_id AS "outletId", menu_item_id AS "menuItemId",
  price_override AS "priceOverride", is_available AS "isAvailable",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const UPDATABLE = { priceOverride: 'price_override', isAvailable: 'is_available' };

export async function insert({ outletId, menuItemId, priceOverride, isAvailable }, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO outlet_menu_items (outlet_id, menu_item_id, price_override, is_available)
     VALUES ($1, $2, $3, COALESCE($4, TRUE))
     RETURNING ${ASSIGNMENT_COLUMNS}`,
    [outletId, menuItemId, priceOverride ?? null, isAvailable ?? null],
  );
  return rows[0];
}

export async function update(outletId, menuItemId, changes, db = pool) {
  const { setClause, values } = buildSetClause(UPDATABLE, changes, 3);
  const { rows } = await db.query(
    `UPDATE outlet_menu_items SET ${setClause}
     WHERE outlet_id = $1 AND menu_item_id = $2
     RETURNING ${ASSIGNMENT_COLUMNS}`,
    [outletId, menuItemId, ...values],
  );
  return rows[0] ?? null;
}

export async function remove(outletId, menuItemId, db = pool) {
  const { rowCount } = await db.query(
    'DELETE FROM outlet_menu_items WHERE outlet_id = $1 AND menu_item_id = $2',
    [outletId, menuItemId],
  );
  return rowCount > 0;
}

// For the sale flow: price + name of the requested items AT THIS OUTLET.
// Items not assigned to the outlet simply don't come back.
export async function findForSale(outletId, menuItemIds, db = pool) {
  const { rows } = await db.query(
    `SELECT m.id AS "menuItemId", m.name,
            COALESCE(omi.price_override, m.base_price) AS "unitPrice",
            (omi.is_available AND m.is_active) AS "sellable"
     FROM outlet_menu_items omi
     JOIN menu_items m ON m.id = omi.menu_item_id
     WHERE omi.outlet_id = $1 AND omi.menu_item_id = ANY($2::int[])`,
    [outletId, menuItemIds],
  );
  return rows;
}

// The outlet's menu: assigned items with the price the outlet actually charges.
// onlySellable = what the till shows: item active at HQ AND available at outlet.
// Uses the uq_outlet_menu_item index (outlet_id is its first column).
export async function findMenuForOutlet(outletId, { onlySellable }, db = pool) {
  const { rows } = await db.query(
    `SELECT m.id AS "menuItemId", m.sku, m.name, m.description, m.category,
            m.base_price      AS "basePrice",
            omi.price_override AS "priceOverride",
            COALESCE(omi.price_override, m.base_price) AS "price",
            omi.is_available  AS "isAvailable",
            m.is_active       AS "isActive",
            COALESCE(i.quantity, 0) AS "stock"
     FROM outlet_menu_items omi
     JOIN menu_items m ON m.id = omi.menu_item_id
     LEFT JOIN inventory i
            ON i.outlet_id = omi.outlet_id AND i.menu_item_id = omi.menu_item_id
     WHERE omi.outlet_id = $1
       AND ($2::boolean = FALSE OR (omi.is_available AND m.is_active))
     ORDER BY m.category NULLS LAST, m.name`,
    [outletId, onlySellable],
  );
  return rows;
}
