import pool from '../db/pool.js';
import { buildSetClause } from './sqlHelpers.js';

const COLUMNS = `
  id, code, name, address, is_active AS "isActive",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const UPDATABLE = { code: 'code', name: 'name', address: 'address', isActive: 'is_active' };

export async function findAll(db = pool) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM outlets ORDER BY name`);
  return rows;
}

export async function findById(id, db = pool) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM outlets WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function insert(outlet, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO outlets (code, name, address, is_active)
     VALUES ($1, $2, $3, COALESCE($4, TRUE))
     RETURNING ${COLUMNS}`,
    [outlet.code, outlet.name, outlet.address ?? null, outlet.isActive ?? null],
  );
  return rows[0];
}

export async function update(id, changes, db = pool) {
  const { setClause, values } = buildSetClause(UPDATABLE, changes, 2);
  const { rows } = await db.query(
    `UPDATE outlets SET ${setClause} WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, ...values],
  );
  return rows[0] ?? null;
}
