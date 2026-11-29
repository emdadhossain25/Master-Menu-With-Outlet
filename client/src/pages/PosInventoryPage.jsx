import { useState } from 'react';
import { useParams } from 'react-router';
import { inventoryApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAction } from '../hooks/useAction.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import OutletHeader from '../components/OutletHeader.jsx';
import { formatDateTime } from '../utils/format.js';

const LOW_STOCK = 5;

// Outlet: stock on hand. Receive deliveries / write off waste (relative),
// or correct after a physical count (absolute).
export default function PosInventoryPage() {
  const outletId = Number(useParams().outletId);
  const [lowOnly, setLowOnly] = useState(false);

  const { data, loading, error, reload } = useAsync(
    () => inventoryApi.list(outletId, lowOnly ? LOW_STOCK : undefined),
    [outletId, lowOnly],
  );
  const { run, saving, error: actionError } = useAction(reload);
  const rows = data?.data ?? [];

  return (
    <>
      <OutletHeader outletId={outletId} title="Outlet screens" />
      <ErrorMessage error={error || actionError} />

      <section className="card">
        <div className="toolbar">
          <label className="checkbox">
            <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
            Only {LOW_STOCK} or fewer left
          </label>
          <span className="muted">{rows.length} items</span>
        </div>

        {loading && !data ? (
          <p className="muted">Loading...</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">On hand</th>
                <th>Receive / write off</th>
                <th>Set after count</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <StockRow
                  key={`${row.menuItemId}-${row.quantity}`} // resets inputs after a save
                  row={row}
                  saving={saving}
                  onAdjust={(delta) => run(() => inventoryApi.adjust(outletId, row.menuItemId, delta))}
                  onSet={(quantity) => run(() => inventoryApi.set(outletId, row.menuItemId, quantity))}
                />
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    {lowOnly ? 'Nothing is running low.' : 'No items assigned to this outlet.'}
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

function StockRow({ row, saving, onAdjust, onSet }) {
  const [delta, setDelta] = useState('');
  const [count, setCount] = useState('');
  const d = Number(delta);

  return (
    <tr>
      <td>
        {row.name}
        <div className="muted small mono">{row.sku}</div>
      </td>
      <td className={`num ${row.quantity <= LOW_STOCK ? 'text-warn' : ''}`}>
        <strong>{row.quantity}</strong>
      </td>
      <td>
        <div className="inline-edit">
          <input
            type="number"
            step="1"
            placeholder="+20 / -2"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
          />
          {delta !== '' && Number.isInteger(d) && d !== 0 && (
            <button className="btn btn-sm btn-primary" disabled={saving} onClick={() => onAdjust(d)}>
              {d > 0 ? 'Add' : 'Remove'}
            </button>
          )}
        </div>
      </td>
      <td>
        <div className="inline-edit">
          <input
            type="number"
            min="0"
            step="1"
            placeholder={String(row.quantity)}
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
          {count !== '' && Number(count) !== row.quantity && (
            <button className="btn btn-sm btn-primary" disabled={saving} onClick={() => onSet(Number(count))}>
              Set
            </button>
          )}
        </div>
      </td>
      <td className="muted small">{formatDateTime(row.updatedAt)}</td>
    </tr>
  );
}
