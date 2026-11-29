import { NavLink } from 'react-router';
import { outletsApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import ErrorMessage from './ErrorMessage.jsx';

// Top of every outlet-side screen: outlet name + tabs (Till / Sales / Inventory).
// The outlet staff never sees HQ screens from here, only their own outlet.
export default function OutletHeader({ outletId, title }) {
  const { data, error } = useAsync(() => outletsApi.get(outletId), [outletId]);
  const outlet = data?.data;

  return (
    <div className="page-header">
      <ErrorMessage error={error} />
      <div className="outlet-header">
        <div>
          <NavLink to="/pos" className="muted small">
            ← Switch outlet
          </NavLink>
          <h1>
            {outlet?.name ?? 'Outlet'} <span className="mono muted">{outlet?.code}</span>
          </h1>
          {outlet && !outlet.isActive && (
            <p className="text-warn small">This outlet is closed by HQ. Sales are blocked.</p>
          )}
        </div>
        <nav className="tabs" aria-label={title}>
          <NavLink to={`/pos/${outletId}`} end>
            Till
          </NavLink>
          <NavLink to={`/pos/${outletId}/sales`}>Sales</NavLink>
          <NavLink to={`/pos/${outletId}/inventory`}>Inventory</NavLink>
        </nav>
      </div>
    </div>
  );
}
