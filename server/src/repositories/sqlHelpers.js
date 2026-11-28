// Builds "col1 = $1, col2 = $2" for PATCH-style updates.
//
// columnMap whitelists which JS fields may be updated and their column names:
//   { basePrice: 'base_price', name: 'name' }
// Column names come ONLY from this map (our code), values go in as $n params,
// so user input can never inject SQL.
//
// startIndex lets the caller reserve $1.. for its WHERE clause.
export function buildSetClause(columnMap, data, startIndex = 1) {
  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(columnMap)) {
    if (data[field] !== undefined) {
      values.push(data[field]);
      sets.push(`${column} = $${startIndex + values.length - 1}`);
    }
  }
  return { setClause: sets.join(', '), values };
}
