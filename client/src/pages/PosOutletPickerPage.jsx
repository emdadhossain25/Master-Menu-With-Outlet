import { Link } from 'react-router';
import { outletsApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import ErrorMessage from '../components/ErrorMessage.jsx';

// Outlet side entry point: "which outlet is this terminal?"
// (No login in this assessment, so the cashier just picks one.)
export default function PosOutletPickerPage() {
  const { data, loading, error } = useAsync(() => outletsApi.list(), []);
  const outlets = (data?.data ?? []).filter((o) => o.isActive);

  return (
    <>
      <div className="page-header">
        <h1>Point of sale</h1>
        <p className="muted">Choose the outlet this terminal belongs to.</p>
      </div>

      <ErrorMessage error={error} />
      {loading && !data ? (
        <p className="muted">Loading...</p>
      ) : (
        <div className="cards">
          {outlets.map((o) => (
            <Link key={o.id} to={`/pos/${o.id}`} className="card outlet-card card-link">
              <span className="mono muted">{o.code}</span>
              <h3>{o.name}</h3>
              <p className="muted small">{o.address ?? 'No address'}</p>
            </Link>
          ))}
          {outlets.length === 0 && <p className="muted">No open outlets. Create one under HQ → Outlets.</p>}
        </div>
      )}
    </>
  );
}
