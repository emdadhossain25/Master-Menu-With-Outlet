import { useState } from 'react';
import { Link } from 'react-router';
import { outletsApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAction } from '../hooks/useAction.js';
import ErrorMessage from '../components/ErrorMessage.jsx';

const EMPTY_FORM = { code: '', name: '', address: '' };

// HQ: list of outlets, add a new one, open/close, go to its menu.
export default function OutletsPage() {
  const { data, loading, error, reload } = useAsync(() => outletsApi.list(), []);
  const [form, setForm] = useState(EMPTY_FORM);
  const { run, saving, error: actionError } = useAction(reload);

  const outlets = data?.data ?? [];

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await run(() =>
      outletsApi.create({
        code: form.code,
        name: form.name,
        address: form.address.trim() || null,
      }),
    );
    if (ok) setForm(EMPTY_FORM);
  }

  const field = (key) => ({
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <>
      <div className="page-header">
        <h1>Outlets</h1>
        <p className="muted">Open an outlet to assign menu items, set its prices and stock.</p>
      </div>

      <ErrorMessage error={error || actionError} />

      {loading && !data ? (
        <p className="muted">Loading...</p>
      ) : (
        <div className="cards">
          {outlets.map((o) => (
            <div key={o.id} className={`card outlet-card ${o.isActive ? '' : 'row-muted'}`}>
              <div className="outlet-card-head">
                <span className="mono">{o.code}</span>
                <span className={`badge ${o.isActive ? 'badge-ok' : 'badge-off'}`}>
                  {o.isActive ? 'Open' : 'Closed'}
                </span>
              </div>
              <h3>{o.name}</h3>
              <p className="muted small">{o.address ?? 'No address'}</p>
              <div className="form-actions">
                <Link className="btn btn-primary btn-sm" to={`/outlets/${o.id}`}>
                  Menu & stock
                </Link>
                <button
                  className="btn btn-sm"
                  disabled={saving}
                  onClick={() => run(() => outletsApi.update(o.id, { isActive: !o.isActive }))}
                >
                  {o.isActive ? 'Close outlet' : 'Reopen'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="card">
        <h2>New outlet</h2>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            Code
            <input required placeholder="SYL-ZIN" pattern="[A-Za-z0-9-]{2,20}" {...field('code')} />
          </label>
          <label>
            Name
            <input required maxLength={120} {...field('name')} />
          </label>
          <label className="span-2">
            Address
            <input maxLength={500} {...field('address')} />
          </label>
          <div className="form-actions span-2">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              Create outlet
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
