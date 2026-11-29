import { useState } from 'react';
import { useParams } from 'react-router';
import { outletsApi, salesApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAction } from '../hooks/useAction.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import OutletHeader from '../components/OutletHeader.jsx';
import Receipt from '../components/Receipt.jsx';
import { formatMoney } from '../utils/format.js';

// Outlet: the till. Tap items to build a cart, then charge.
export default function PosTillPage() {
  const outletId = Number(useParams().outletId);
  // key: switching outlet throws away the old outlet's cart
  return <Till key={outletId} outletId={outletId} />;
}

function Till({ outletId }) {
  // only sellable items (assigned + available + active at HQ)
  const menu = useAsync(() => outletsApi.menu(outletId), [outletId]);
  const [cart, setCart] = useState({}); // { [menuItemId]: quantity }
  const [lastSale, setLastSale] = useState(null);

  // after a sale (or a failed one) reload the menu: stock has changed
  const { run, saving, error } = useAction(menu.reload);

  const items = menu.data?.data ?? [];
  const itemById = new Map(items.map((i) => [i.menuItemId, i]));

  // drop cart lines whose item vanished from the menu after a reload
  const lines = Object.entries(cart)
    .map(([id, quantity]) => ({ item: itemById.get(Number(id)), quantity }))
    .filter((l) => l.item);

  // display only - the server computes the real total. Summed in cents (no float drift).
  const totalCents = lines.reduce((sum, l) => sum + Math.round(l.item.price * 100) * l.quantity, 0);

  function changeQty(menuItemId, delta) {
    setLastSale(null);
    setCart((c) => {
      const next = (c[menuItemId] ?? 0) + delta;
      const copy = { ...c };
      if (next <= 0) delete copy[menuItemId];
      else copy[menuItemId] = next;
      return copy;
    });
  }

  async function checkout() {
    let sale;
    const ok = await run(async () => {
      const res = await salesApi.create(
        outletId,
        lines.map((l) => ({ menuItemId: l.item.menuItemId, quantity: l.quantity })),
      );
      sale = res.data;
    });
    if (ok) {
      setCart({});
      setLastSale(sale);
    }
  }

  const byCategory = groupBy(items, (i) => i.category ?? 'Other');

  return (
    <>
      <OutletHeader outletId={outletId} title="Outlet screens" />
      <ErrorMessage error={menu.error} />

      <div className="till">
        <section className="card till-menu">
          {menu.loading && !menu.data && <p className="muted">Loading menu...</p>}
          {menu.data && items.length === 0 && (
            <p className="muted">Nothing on this outlet's menu yet. HQ assigns items under Outlets.</p>
          )}
          {[...byCategory].map(([category, catItems]) => (
            <div key={category} className="till-category">
              <h2>{category}</h2>
              <div className="item-grid">
                {catItems.map((item) => {
                  const inCart = cart[item.menuItemId] ?? 0;
                  const left = item.stock - inCart;
                  return (
                    <button
                      key={item.menuItemId}
                      className={`item-tile ${inCart ? 'item-tile-selected' : ''}`}
                      disabled={left <= 0 || saving}
                      onClick={() => changeQty(item.menuItemId, 1)}
                    >
                      <span className="item-name">{item.name}</span>
                      <span className="item-price">{formatMoney(item.price)}</span>
                      <span className={`small ${left <= 5 ? 'text-warn' : 'muted'}`}>
                        {item.stock === 0 ? 'Out of stock' : `${left} left`}
                      </span>
                      {inCart > 0 && <span className="item-count">{inCart}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <aside className="card till-cart">
          <h2>Current order</h2>
          {lines.length === 0 ? (
            <p className="muted">Tap an item to add it.</p>
          ) : (
            <ul className="cart-lines">
              {lines.map(({ item, quantity }) => (
                <li key={item.menuItemId}>
                  <div>
                    {item.name}
                    <div className="muted small">
                      {formatMoney(item.price)} × {quantity}
                    </div>
                  </div>
                  <div className="qty">
                    <button
                      className="btn btn-sm"
                      aria-label={`Remove one ${item.name}`}
                      disabled={saving}
                      onClick={() => changeQty(item.menuItemId, -1)}
                    >
                      −
                    </button>
                    <span>{quantity}</span>
                    <button
                      className="btn btn-sm"
                      aria-label={`Add one ${item.name}`}
                      disabled={saving || quantity >= item.stock}
                      onClick={() => changeQty(item.menuItemId, 1)}
                    >
                      +
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="cart-total">
            <span>Total</span>
            <strong>{formatMoney(totalCents / 100)}</strong>
          </div>

          <ErrorMessage error={error} />

          <div className="form-actions">
            <button
              className="btn btn-primary btn-block"
              disabled={lines.length === 0 || saving}
              onClick={checkout}
            >
              {saving ? 'Charging...' : 'Charge'}
            </button>
            {lines.length > 0 && (
              <button className="btn" disabled={saving} onClick={() => setCart({})}>
                Clear
              </button>
            )}
          </div>

          {lastSale && (
            <div className="sale-done">
              <div className="alert alert-ok">Sale complete.</div>
              <Receipt sale={lastSale} />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

// [{category:'A'},{category:'B'},{category:'A'}] -> Map { A: [..2], B: [..1] }, keeps order
function groupBy(list, keyFn) {
  const map = new Map();
  for (const x of list) {
    const k = keyFn(x);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(x);
  }
  return map;
}
