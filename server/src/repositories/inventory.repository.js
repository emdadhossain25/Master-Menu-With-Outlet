import pool from '../db/pool.js';

// Step 3 only needs to create the stock row when an item is assigned.
// Stock adjustments and the sale deduction come in later steps.

export async function insert({ outletId, menuItemId, quantity }, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO inventory (outlet_id, menu_item_id, quantity)
     VALUES ($1, $2, $3)
     RETURNING quantity`,
    [outletId, menuItemId, quantity],
  );
  return rows[0];
}
