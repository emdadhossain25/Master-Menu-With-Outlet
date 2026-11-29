import { useState } from 'react';
import { useParams } from 'react-router';
import { salesApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import OutletHeader from '../components/OutletHeader.jsx';
import Receipt from '../components/Receipt.jsx';
import { formatDateTime, formatMoney } from '../utils/format.js';

const PAGE_SIZE = 20;

// Outlet: today's (and older) sales, newest first. Click one to see its receipt.
export default function PosSalesPage() {
  const outletId = Number(useParams().outletId);
  const [offset, setOffset] = useState(0);
  const [openSaleId, setOpenSaleId] = useState(null);

  const list = useAsync(
    () => salesApi.list(outletId, { limit: PAGE_SIZE, offset }),
    [outletId, offset],
  );
  const detail = useAsync(
    () => (openSaleId ? salesApi.get(outletId, openSaleId) : Promise.resolve(null)),
    [outletId, openSaleId],
  );

  const sales = list.data?.data ?? [];
  const total = list.data?.meta?.total ?? 0;

  return (
    <>
      <OutletHeader outletId={outletId} title="Outlet screens" />
      <ErrorMessage error={list.error} />

      <div className="split">
        <section className="card">
          <div className="toolbar">
            <h2>Sales</h2>
            <span className="muted">{total} total</span>
          </div>
          {list.loading && !list.data ? (
            <p className="muted">Loading...</p>
          ) : (
            <table className="table table-click">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Time</th>
                  <th className="num">Lines</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr
                    key={s.id}
                    className={s.id === openSaleId ? 'row-selected' : ''}
                    onClick={() => setOpenSaleId(s.id)}
                  >
                    <td className="mono">{s.receiptNumber}</td>
                    <td>{formatDateTime(s.createdAt)}</td>
                    <td className="num">{s.lineCount}</td>
                    <td className="num">{formatMoney(s.totalAmount)}</td>
                  </tr>
                ))}
                {sales.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No sales yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
          {total > PAGE_SIZE && (
            <div className="pager">
              <button
                className="btn btn-sm"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                ← Newer
              </button>
              <span className="muted small">
                {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
              </span>
              <button
                className="btn btn-sm"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                Older →
              </button>
            </div>
          )}
        </section>

        <section className="card">
          <h2>Receipt</h2>
          <ErrorMessage error={detail.error} />
          {!openSaleId && <p className="muted">Select a sale.</p>}
          {openSaleId && detail.loading && <p className="muted">Loading...</p>}
          {openSaleId && !detail.loading && detail.data && <Receipt sale={detail.data.data} />}
        </section>
      </div>
    </>
  );
}
