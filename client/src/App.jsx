import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout.jsx';
import MenuItemsPage from './pages/MenuItemsPage.jsx';
import OutletsPage from './pages/OutletsPage.jsx';
import OutletMenuPage from './pages/OutletMenuPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import PosOutletPickerPage from './pages/PosOutletPickerPage.jsx';
import PosTillPage from './pages/PosTillPage.jsx';
import PosSalesPage from './pages/PosSalesPage.jsx';
import PosInventoryPage from './pages/PosInventoryPage.jsx';

// URL -> screen map (like a Navigation graph)
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/menu-items" replace />} />

        {/* HQ */}
        <Route path="menu-items" element={<MenuItemsPage />} />
        <Route path="outlets" element={<OutletsPage />} />
        <Route path="outlets/:outletId" element={<OutletMenuPage />} />
        <Route path="reports" element={<ReportsPage />} />

        {/* Outlet terminal */}
        <Route path="pos" element={<PosOutletPickerPage />} />
        <Route path="pos/:outletId" element={<PosTillPage />} />
        <Route path="pos/:outletId/sales" element={<PosSalesPage />} />
        <Route path="pos/:outletId/inventory" element={<PosInventoryPage />} />

        <Route path="*" element={<p>Page not found.</p>} />
      </Route>
    </Routes>
  );
}
