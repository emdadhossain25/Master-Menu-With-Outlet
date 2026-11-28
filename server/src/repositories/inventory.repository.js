import pool from '../db/pool.js';

// Stock of one menu item at one outlet. The row is created when HQ assigns
// the item to the outlet (see outletMenu.service), deleted when unassigned.

const COLUMNS = `
  i.outlet_id AS "outletId", i.menu_item_id AS "menuItemId",
  m.sku, m.name, m.category,
  i.quantity, i.updated_at AS "updatedAt"`;

export async function insert({ outletId, menuItemId, quantity }, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO inventory (outlet_id, menu_item_id, quantity)
     VALUES ($1, $2, $3)
     RETURNING quantity`,
    [outletId, menuItemId, quantity],
  );
  return rows[0];
}

// maxQuantity: only rows at or below this level ("low stock" screen)
export async function findByOutlet(outletId, { maxQuantity }, db = pool) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS}
     FROM inventory i
     JOIN menu_items m ON m.id = i.menu_item_id
     WHERE i.outlet_id = $1
       AND ($2::int IS NULL OR i.quantity <= $2)
     ORDER BY i.quantity, m.name`,
    [outletId, maxQuantity ?? null],
  );
  return rows;
}

export async function findOne(outletId, menuItemId, db = pool) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS}
     FROM inventory i
     JOIN menu_items m ON m.id = i.menu_item_id
     WHERE i.outlet_id = $1 AND i.menu_item_id = $2`,
    [outletId, menuItemId],
  );
  return rows[0] ?? null;
}

// Absolute set, e.g. after a physical stock count.
export async function setQuantity(outletId, menuItemId, quantity, db = pool) {
  const { rows } = await db.query(
    `UPDATE inventory SET quantity = $3
     WHERE outlet_id = $1 AND menu_item_id = $2
     RETURNING quantity`,
    [outletId, menuItemId, quantity],
  );
  return rows[0] ?? null;
}

// Relative change: +20 delivery, -3 wastage. The sale flow will use the same idea.
//
// Why "quantity = quantity + $3" and not read-then-write in JS?
//   JS way:  SELECT quantity (10) -> compute 10 - 3 -> UPDATE SET quantity = 7
//   Two requests at once both read 10 and both write 7: one change is LOST.
// Doing the math inside one UPDATE is atomic: Postgres locks the row, so the
// second request waits and then sees the first one's result.
//
// "AND quantity + $3 >= 0" makes the update a no-op instead of going negative.
// Returns null when nothing was updated (not assigned OR not enough stock);
// the service figures out which.
export async function adjustQuantity(outletId, menuItemId, delta, db = pool) {
  const { rows } = await db.query(
    `UPDATE inventory SET quantity = quantity + $3
     WHERE outlet_id = $1 AND menu_item_id = $2
       AND quantity + $3 >= 0
     RETURNING quantity`,
    [outletId, menuItemId, delta],
  );
  return rows[0] ?? null;
}
