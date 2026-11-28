import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { inventoryApi, menuItemsApi, outletsApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAction } from '../hooks/useAction.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { formatMoney, toNumberOrNull } from '../utils/format.js';

// HQ view of ONE outlet: which master items it sells, at what price, how much stock.
export default function OutletMenuPage() {
  const outletId = Number(useParams().outletId);

  const outlet = useAsync(() => outletsApi.get(outletId), [outletId]);
  // includeUnavailable=true: HQ must also see items hidden from the till
  const menu = useAsync(() => outletsApi.menu(outletId, true), [outletId]);
  const masterItems = useAsync(() => menuItemsApi.list({ isActive: true, limit: 100 }), []);

  const { run, saving, error: actionError } = useAction(menu.reload);

  const rows = menu.data?.data ?? [];
  const assignedIds = new Set(rows.map((r) => r.menuItemId));
  const assignable = (masterItems.data?.data ?? []).filter((m) => !assignedIds.has(m.id));

  if (outlet.error) return <ErrorMessage error={outlet.error} />;

  return (
    <>
      <div className="page-header">
        <Link to="/outlets" className="muted small">
          ← All outlets
        </Link>
        <h1>
          {outlet.data?.data.name ?? 'Outlet'}{' '}
          <span className="mono muted">{outlet.data?.data.code}</span>
        </h1>
        <p className="muted">
          Leave the outlet price empty to use the HQ base price.
        </p>
      </div>

      <AssignForm
        items={assignable}
        saving={saving}
        onAssign={(body) => run(() => outletsApi.assign(outletId, body))}
      />

      <ErrorMessage error={menu.error || actionError} />

      <section className="card">
        <h2>Assigned items ({rows.length})</h2>
        {menu.loading && !menu.data ? (
          <p className="muted">Loading...</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Base price</th>
                <th>Outlet price</th>
                <th className="num">Selling at</th>
                <th>Stock</th>
                <th>On till</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <AssignmentRow
                  // key includes the values, so the inputs reset after a save
                  key={`${row.menuItemId}-${row.priceOverride}-${row.stock}`}
                  row={row}
                  saving={saving}
                  onSavePrice={(priceOverride) =>
                    run(() => outletsApi.updateAssignment(outletId, row.menuItemId, { priceOverride }))
                  }
                  onSetStock={(quantity) =>
                    run(() => inventoryApi.set(outletId, row.menuItemId, quantity))
                  }
                  onToggleAvailable={() =>
                    run(() =>
                      outletsApi.updateAssignment(outletId, row.menuItemId, {
                        isAvailable: !row.isAvailable,
                      }),
                    )
                  }
                  onRemove={() => {
                    if (window.confirm(`Remove "${row.name}" from this outlet? Its stock row is deleted too.`)) {
                      run(() => outletsApi.unassign(outletId, row.menuItemId));
                    }
                  }}
                />
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    Nothing assigned yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

function AssignForm({ items, saving, onAssign }) {
  const [menuItemId, setMenuItemId] = useState('');
  const [priceOverride, setPriceOverride] = useState('');
  const [initialStock, setInitialStock] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await onAssign({
      menuItemId: Number(menuItemId),
      priceOverride: toNumberOrNull(priceOverride),
      initialStock: toNumberOrNull(initialStock) ?? 0,
    });
    if (ok) {
      setMenuItemId('');
      setPriceOverride('');
      setInitialStock('');
    }
  }

  return (
    <section className="card">
      <h2>Assign a master item</h2>
      {items.length === 0 ? (
        <p className="muted">Every active master item is already assigned to this outlet.</p>
      ) : (
        <form className="form-row" onSubmit={handleSubmit}>
          <label>
            Item
            <select required value={menuItemId} onChange={(e) => setMenuItemId(e.target.value)}>
              <option value="">Choose...</option>
              {items.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({formatMoney(m.basePrice)})
                </option>
              ))}
            </select>
          </label>
          <label>
            Outlet price
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="base price"
              value={priceOverride}
              onChange={(e) => setPriceOverride(e.target.value)}
            />
          </label>
          <label>
            Opening stock
            <input
              type="number"
              min="0"
              step="1"
              placeholder="0"
              value={initialStock}
              onChange={(e) => setInitialStock(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Assign
          </button>
        </form>
      )}
    </section>
  );
}

// One table row with its own small inputs for price and stock.
function AssignmentRow({ row, saving, onSavePrice, onSetStock, onToggleAvailable, onRemove }) {
  const [price, setPrice] = useState(row.priceOverride ?? '');
  const [stock, setStock] = useState(String(row.stock));

  const priceChanged = String(price) !== String(row.priceOverride ?? '');
  const stockChanged = stock !== String(row.stock);
  const hiddenFromTill = !row.isAvailable || !row.isActive;

  return (
    <tr className={hiddenFromTill ? 'row-muted' : ''}>
      <td>
        {row.name}
        <div className="muted small mono">{row.sku}</div>
        {!row.isActive && <div className="small text-warn">Deactivated at HQ</div>}
      </td>
      <td className="num">{formatMoney(row.basePrice)}</td>
      <td>
        <div className="inline-edit">
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="base"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          {priceChanged && (
            <button className="btn btn-sm btn-primary" disabled={saving} onClick={() => onSavePrice(toNumberOrNull(price))}>
              Save
            </button>
          )}
        </div>
      </td>
      <td className="num">
        {formatMoney(row.price)}
        {row.priceOverride !== null && <div className="small muted">override</div>}
      </td>
      <td>
        <div className="inline-edit">
          <input
            type="number"
            min="0"
            step="1"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className={row.stock <= 5 ? 'input-warn' : ''}
          />
          {stockChanged && stock !== '' && (
            <button className="btn btn-sm btn-primary" disabled={saving} onClick={() => onSetStock(Number(stock))}>
              Set
            </button>
          )}
        </div>
      </td>
      <td>
        <button className="btn btn-sm" disabled={saving} onClick={onToggleAvailable}>
          {row.isAvailable ? 'Shown' : 'Hidden'}
        </button>
      </td>
      <td className="actions">
        <button className="btn btn-sm btn-danger" disabled={saving} onClick={onRemove}>
          Remove
        </button>
      </td>
    </tr>
  );
}
