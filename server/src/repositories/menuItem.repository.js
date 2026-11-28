import pool from '../db/pool.js';
import { buildSetClause } from './sqlHelpers.js';

// Data access only: SQL in, plain objects out. No business rules here
// (that's the service's job), like a Room DAO.
//
// Every function takes an optional `db`. Default is the pool; a service
// running a transaction passes its client so the query joins that transaction.

// snake_case columns -> camelCase keys for the API
const COLUMNS = `
  id, sku, name, description, category,
  base_price AS "basePrice", is_active AS "isActive",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const UPDATABLE = {
  sku: 'sku',
  name: 'name',
  description: 'description',
  category: 'category',
  basePrice: 'base_price',
  isActive: 'is_active',
};

export async function findAll({ search, category, isActive, limit, offset }, db = pool) {
  const where = [];
  const values = [];

  if (search) {
    values.push(`%${search}%`);
    where.push(`(name ILIKE $${values.length} OR sku ILIKE $${values.length})`);
  }
  if (category) {
    values.push(category);
    where.push(`category = $${values.length}`);
  }
  if (isActive !== undefined) {
    values.push(isActive);
    where.push(`is_active = $${values.length}`);
  }

  values.push(limit, offset);
  // COUNT(*) OVER () = total matching rows, computed in the same query
  const { rows } = await db.query(
    `SELECT ${COLUMNS}, COUNT(*) OVER () AS "totalCount"
     FROM menu_items
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY category NULLS LAST, name
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  const total = rows[0]?.totalCount ?? 0;
  return { items: rows.map(({ totalCount, ...item }) => item), total };
}

export async function findById(id, db = pool) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM menu_items WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function insert(item, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO menu_items (sku, name, description, category, base_price, is_active)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6, TRUE))
     RETURNING ${COLUMNS}`,
    [
      item.sku,
      item.name,
      item.description ?? null,
      item.category ?? null,
      item.basePrice,
      item.isActive ?? null,
    ],
  );
  return rows[0];
}

export async function update(id, changes, db = pool) {
  const { setClause, values } = buildSetClause(UPDATABLE, changes, 2);
  const { rows } = await db.query(
    `UPDATE menu_items SET ${setClause} WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, ...values],
  );
  return rows[0] ?? null;
}

export async function remove(id, db = pool) {
  const { rowCount } = await db.query('DELETE FROM menu_items WHERE id = $1', [id]);
  return rowCount > 0;
}
