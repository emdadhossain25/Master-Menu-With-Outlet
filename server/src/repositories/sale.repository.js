import pool from '../db/pool.js';

// "DHK-GUL-000042": outlet code + zero-padded per-outlet number.
// Built in SQL so every query returns it the same way.
const RECEIPT_NUMBER = `o.code || '-' || LPAD(s.receipt_no::text, 6, '0')`;

const SALE_COLUMNS = `
  s.id, s.outlet_id AS "outletId", o.code AS "outletCode",
  s.receipt_no AS "receiptNo", ${RECEIPT_NUMBER} AS "receiptNumber",
  s.total_amount AS "totalAmount", s.created_at AS "createdAt"`;

// Next receipt number for the outlet. MUST run inside the sale transaction.
//
// Upsert: the first sale of a new outlet creates its counter row (=1),
// every later sale increments it. Either way the row stays LOCKED until
// COMMIT/ROLLBACK, so concurrent sales at the same outlet line up here
// one by one and each gets a different number. If the sale rolls back,
// the increment rolls back too, so numbers have no gaps.
export async function nextReceiptNumber(outletId, db) {
  const { rows } = await db.query(
    `INSERT INTO outlet_receipt_sequences (outlet_id, last_number)
     VALUES ($1, 1)
     ON CONFLICT (outlet_id)
     DO UPDATE SET last_number = outlet_receipt_sequences.last_number + 1
     RETURNING last_number`,
    [outletId],
  );
  return rows[0].last_number;
}

// total starts at 0 and is filled by updateTotal() once the lines exist
export async function insertSale({ outletId, receiptNo }, db) {
  const { rows } = await db.query(
    `INSERT INTO sales (outlet_id, receipt_no, total_amount)
     VALUES ($1, $2, 0)
     RETURNING id`,
    [outletId, receiptNo],
  );
  return rows[0].id;
}

// All lines in ONE insert: unnest() turns parallel arrays into rows,
// so 1 line or 50 lines is still a single round trip.
export async function insertItems(saleId, lines, db) {
  await db.query(
    `INSERT INTO sale_items (sale_id, menu_item_id, item_name, quantity, unit_price)
     SELECT $1, * FROM unnest($2::int[], $3::text[], $4::int[], $5::numeric[])`,
    [
      saleId,
      lines.map((l) => l.menuItemId),
      lines.map((l) => l.name),
      lines.map((l) => l.quantity),
      lines.map((l) => l.unitPrice),
    ],
  );
}

// Total = sum of the generated line_total column. Postgres NUMERIC math is
// exact; summing JS floats (0.1 + 0.2 = 0.30000000000000004) is not.
export async function updateTotal(saleId, db) {
  await db.query(
    `UPDATE sales
     SET total_amount = (SELECT COALESCE(SUM(line_total), 0) FROM sale_items WHERE sale_id = $1)
     WHERE id = $1`,
    [saleId],
  );
}

export async function findById(outletId, saleId, db = pool) {
  const { rows } = await db.query(
    `SELECT ${SALE_COLUMNS},
            json_agg(json_build_object(
              'menuItemId', si.menu_item_id,
              'name',       si.item_name,
              'quantity',   si.quantity,
              'unitPrice',  si.unit_price,
              'lineTotal',  si.line_total
            ) ORDER BY si.id) AS items
     FROM sales s
     JOIN outlets o     ON o.id = s.outlet_id
     JOIN sale_items si ON si.sale_id = s.id
     WHERE s.outlet_id = $1 AND s.id = $2
     GROUP BY s.id, o.code`,
    [outletId, saleId],
  );
  return rows[0] ?? null;
}

// Newest first, optional date range. Served by idx_sales_outlet_created.
export async function findByOutlet(outletId, { from, to, limit, offset }, db = pool) {
  const { rows } = await db.query(
    `SELECT ${SALE_COLUMNS},
            (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS "lineCount",
            COUNT(*) OVER () AS "totalCount"
     FROM sales s
     JOIN outlets o ON o.id = s.outlet_id
     WHERE s.outlet_id = $1
       AND ($2::timestamptz IS NULL OR s.created_at >= $2)
       AND ($3::timestamptz IS NULL OR s.created_at <  $3)
     ORDER BY s.created_at DESC, s.id DESC
     LIMIT $4 OFFSET $5`,
    [outletId, from ?? null, to ?? null, limit, offset],
  );
  const total = rows[0]?.totalCount ?? 0;
  return { sales: rows.map(({ totalCount, ...sale }) => sale), total };
}
