import { useState } from 'react';
import { menuItemsApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAction } from '../hooks/useAction.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { formatMoney, toNumberOrNull } from '../utils/format.js';

const EMPTY_FORM = { sku: '', name: '', category: '', basePrice: '', description: '' };

// HQ: master menu. Create, edit, activate/deactivate, delete items.
export default function MenuItemsPage() {
  const [search, setSearch] = useState('');
  const { data, loading, error, reload } = useAsync(
    () => menuItemsApi.list({ search, limit: 100 }),
    [search],
  );

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null); // null = creating a new item
  const { run, saving, error: actionError } = useAction(reload);

  const items = data?.data ?? [];

  function startEdit(item) {
    setEditingId(item.id);
    setForm({
      sku: item.sku,
      name: item.name,
      category: item.category ?? '',
      basePrice: String(item.basePrice),
      description: item.description ?? '',
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const body = {
      sku: form.sku,
      name: form.name,
      category: form.category.trim() || null,
      description: form.description.trim() || null,
      basePrice: toNumberOrNull(form.basePrice),
    };
    const ok = await run(() =>
      editingId ? menuItemsApi.update(editingId, body) : menuItemsApi.create(body),
    );
    if (ok) resetForm();
  }

  function toggleActive(item) {
    run(() => menuItemsApi.update(item.id, { isActive: !item.isActive }));
  }

  function remove(item) {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    run(() => menuItemsApi.remove(item.id));
  }

  const field = (key) => ({
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <>
      <div className="page-header">
        <h1>Master menu</h1>
        <p className="muted">Items created here can be assigned to any outlet.</p>
      </div>

      <section className="card">
        <h2>{editingId ? 'Edit item' : 'New item'}</h2>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            SKU
            <input required maxLength={40} placeholder="BRG-CLS" {...field('sku')} />
          </label>
          <label>
            Name
            <input required maxLength={120} {...field('name')} />
          </label>
          <label>
            Category
            <input maxLength={60} placeholder="Burgers" {...field('category')} />
          </label>
          <label>
            Base price
            <input required type="number" min="0" step="0.01" {...field('basePrice')} />
          </label>
          <label className="span-2">
            Description
            <input maxLength={1000} {...field('description')} />
          </label>
          <div className="form-actions span-2">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {editingId ? 'Save changes' : 'Create item'}
            </button>
            {editingId && (
              <button type="button" className="btn" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <ErrorMessage error={actionError} />

      <section className="card">
        <div className="toolbar">
          <input
            type="search"
            placeholder="Search name or SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="muted">{data?.meta?.total ?? 0} items</span>
        </div>

        <ErrorMessage error={error} />
        {loading && !data ? (
          <p className="muted">Loading...</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Name</th>
                <th>Category</th>
                <th className="num">Base price</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className={item.isActive ? '' : 'row-muted'}>
                  <td className="mono">{item.sku}</td>
                  <td>
                    {item.name}
                    {item.description && <div className="muted small">{item.description}</div>}
                  </td>
                  <td>{item.category ?? '—'}</td>
                  <td className="num">{formatMoney(item.basePrice)}</td>
                  <td>
                    <span className={`badge ${item.isActive ? 'badge-ok' : 'badge-off'}`}>
                      {item.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="actions">
                    <button className="btn btn-sm" onClick={() => startEdit(item)}>
                      Edit
                    </button>
                    <button className="btn btn-sm" onClick={() => toggleActive(item)} disabled={saving}>
                      {item.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button className="btn btn-sm btn-danger" onClick={() => remove(item)} disabled={saving}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    No items found.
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
