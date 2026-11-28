import pool from '../db/pool.js';

// HQ reports. Read-only aggregate queries straight from sales / sale_items.
// Date filters hit idx_sales_outlet_created. At much bigger volume these would
// read from a pre-aggregated daily summary table instead (see scaling doc).

// Revenue per outlet. LEFT JOIN so outlets with no sales still show up with 0
// (HQ wants to SEE that an outlet sold nothing). The date filter sits in the
// ON clause, not WHERE: in WHERE it would drop those zero-sale outlets again.
export async function revenueByOutlet({ from, to }, db = pool) {
  const { rows } = await db.query(
    `SELECT o.id AS "outletId", o.code, o.name,
            COUNT(s.id)                        AS "saleCount",
            COALESCE(SUM(s.total_amount), 0)   AS "totalRevenue",
            COALESCE(ROUND(AVG(s.total_amount), 2), 0) AS "averageSale"
     FROM outlets o
     LEFT JOIN sales s
            ON s.outlet_id = o.id
           AND ($1::timestamptz IS NULL OR s.created_at >= $1)
           AND ($2::timestamptz IS NULL OR s.created_at <  $2)
     GROUP BY o.id
     ORDER BY "totalRevenue" DESC, o.name`,
    [from ?? null, to ?? null],
  );
  return rows;
}

// Top N items per outlet by quantity sold.
//
//   item_totals: one row per (outlet, item) with qty + revenue
//   ranked:      ROW_NUMBER() restarts at 1 for every outlet (PARTITION BY),
//                ordered by qty, ties broken by revenue then id (stable result)
//   final:       keep rank <= N, fold each outlet's items into a JSON array
//
// Plain "ORDER BY qty LIMIT 5" can't do this: it gives the top 5 overall,
// not the top 5 of EACH outlet.
export async function topItemsByOutlet({ from, to, outletId, limit }, db = pool) {
  const { rows } = await db.query(
    `WITH item_totals AS (
       SELECT s.outlet_id, si.menu_item_id,
              SUM(si.quantity)   AS quantity_sold,
              SUM(si.line_total) AS revenue
       FROM sales s
       JOIN sale_items si ON si.sale_id = s.id
       WHERE ($1::timestamptz IS NULL OR s.created_at >= $1)
         AND ($2::timestamptz IS NULL OR s.created_at <  $2)
         AND ($3::int IS NULL OR s.outlet_id = $3)
       GROUP BY s.outlet_id, si.menu_item_id
     ),
     ranked AS (
       SELECT *,
              ROW_NUMBER() OVER (
                PARTITION BY outlet_id
                ORDER BY quantity_sold DESC, revenue DESC, menu_item_id
              ) AS rank
       FROM item_totals
     )
     SELECT o.id AS "outletId", o.code, o.name,
            COALESCE(
              json_agg(json_build_object(
                'rank',         r.rank,
                'menuItemId',   r.menu_item_id,
                'sku',          m.sku,
                'name',         m.name,
                'quantitySold', r.quantity_sold,
                'revenue',      r.revenue
              ) ORDER BY r.rank) FILTER (WHERE r.rank IS NOT NULL),
              '[]'
            ) AS items
     FROM outlets o
     LEFT JOIN ranked r     ON r.outlet_id = o.id AND r.rank <= $4
     LEFT JOIN menu_items m ON m.id = r.menu_item_id
     WHERE ($3::int IS NULL OR o.id = $3)
     GROUP BY o.id
     ORDER BY o.name`,
    [from ?? null, to ?? null, outletId ?? null, limit],
  );
  return rows;
}
