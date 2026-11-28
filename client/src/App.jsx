import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout.jsx';
import MenuItemsPage from './pages/MenuItemsPage.jsx';
import OutletsPage from './pages/OutletsPage.jsx';
import OutletMenuPage from './pages/OutletMenuPage.jsx';

// URL -> screen map (like a Navigation graph)
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/menu-items" replace />} />
        <Route path="menu-items" element={<MenuItemsPage />} />
        <Route path="outlets" element={<OutletsPage />} />
        <Route path="outlets/:outletId" element={<OutletMenuPage />} />
        <Route path="*" element={<p>Page not found.</p>} />
      </Route>
    </Routes>
  );
}
