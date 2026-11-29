import { useState } from 'react';
import { reportsApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { formatMoney } from '../utils/format.js';

// "2026-11-29" (local date picked in the input) -> ISO instant of LOCAL midnight.
// Sending the bare date would mean UTC midnight, i.e. 6am in Dhaka.
const startOfLocalDay = (yyyyMmDd, plusDays = 0) => {
  if (!yyyyMmDd) return undefined;
  const d = new Date(`${yyyyMmDd}T00:00`);
  d.setDate(d.getDate() + plusDays);
  return d.toISOString();
};

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// HQ: revenue per outlet + top 5 items per outlet, for a date range.
export default function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // The API's "to" is exclusive; the screen's "to" is inclusive, so add a day.
  const query = { from: startOfLocalDay(from), to: startOfLocalDay(to, 1) };
  const rangeInvalid = from && to && from > to;

  const revenue = useAsync(
    () => (rangeInvalid ? Promise.resolve(null) : reportsApi.revenue(query)),
    [query.from, query.to],
  );
  const top = useAsync(
    () => (rangeInvalid ? Promise.resolve(null) : reportsApi.topItems({ ...query, limit: 5 })),
    [query.from, query.to],
  );

  const outlets = revenue.data?.data ?? [];
  const summary = revenue.data?.meta;
  const maxRevenue = Math.max(1, ...outlets.map((o) => Number(o.totalRevenue)));

  return (
    <>
      <div className="page-header">
        <h1>Reports</h1>
        <p className="muted">Sales across all outlets. Leave dates empty for all time.</p>
      </div>

      <section className="card">
        <div className="form-row">
          <label>
            From
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            To (inclusive)
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button
            className="btn"
            onClick={() => {
              setFrom(todayStr());
              setTo(todayStr());
            }}
          >
            Today
          </button>
          {(from || to) && (
            <button
              className="btn"
              onClick={() => {
                setFrom('');
                setTo('');
              }}
            >
              All time
            </button>
          )}
        </div>
        {rangeInvalid && <p className="text-warn small">"From" must not be after "To".</p>}
      </section>

      <ErrorMessage error={revenue.error || top.error} />

      {summary && (
        <div className="stats">
          <div className="card stat">
            <span className="muted small">Total revenue</span>
            <strong>{formatMoney(summary.totalRevenue)}</strong>
          </div>
          <div className="card stat">
            <span className="muted small">Sales</span>
            <strong>{summary.totalSales}</strong>
          </div>
          <div className="card stat">
            <span className="muted small">Average sale</span>
            <strong>
              {formatMoney(summary.totalSales ? summary.totalRevenue / summary.totalSales : 0)}
            </strong>
          </div>
        </div>
      )}

      <section className="card">
        <h2>Revenue by outlet</h2>
        {revenue.loading && !revenue.data ? (
          <p className="muted">Loading...</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Outlet</th>
                <th className="num">Sales</th>
                <th className="num">Average</th>
                <th className="num">Revenue</th>
                <th className="bar-col" />
              </tr>
            </thead>
            <tbody>
              {outlets.map((o) => (
                <tr key={o.outletId}>
                  <td>
                    {o.name} <span className="mono muted">{o.code}</span>
                  </td>
                  <td className="num">{o.saleCount}</td>
                  <td className="num">{formatMoney(o.averageSale)}</td>
                  <td className="num">
                    <strong>{formatMoney(o.totalRevenue)}</strong>
                  </td>
                  <td className="bar-col">
                    <div className="bar" style={{ width: `${(Number(o.totalRevenue) / maxRevenue) * 100}%` }} />
                  </td>
                </tr>
              ))}
              {outlets.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No outlets.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>

      <h2>Top 5 items per outlet</h2>
      {top.loading && !top.data ? (
        <p className="muted">Loading...</p>
      ) : (
        <div className="cards">
          {(top.data?.data ?? []).map((o) => (
            <section key={o.outletId} className="card">
              <h3>
                {o.name} <span className="mono muted">{o.code}</span>
              </h3>
              {o.items.length === 0 ? (
                <p className="muted small">No sales in this period.</p>
              ) : (
                <ol className="top-list">
                  {o.items.map((i) => (
                    <li key={i.menuItemId}>
                      <span>{i.name}</span>
                      <span className="muted small">
                        {i.quantitySold} sold · {formatMoney(i.revenue)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
