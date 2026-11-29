import { NavLink, Outlet } from 'react-router';

// The frame around every page: top bar + the current page in <Outlet />
// (react-router's Outlet = "render the matched child route here",
//  nothing to do with our restaurant outlets).
export default function Layout() {
  return (
    <>
      <header className="topbar">
        <span className="brand">Outlet POS</span>
        <nav>
          <span className="nav-group">HQ</span>
          <NavLink to="/menu-items">Master menu</NavLink>
          <NavLink to="/outlets">Outlets</NavLink>
          <NavLink to="/reports">Reports</NavLink>
          <span className="nav-group">Outlet</span>
          <NavLink to="/pos">POS</NavLink>
        </nav>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
