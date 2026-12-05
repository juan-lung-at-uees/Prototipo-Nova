import { useEffect, useMemo, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { Product } from '../api/types';
import { formatMoney } from '../auth/AuthContext';
import { ProductFormModal } from '../components/ProductFormModal';
import {
  AlertIcon,
  CheckIcon,
  PencilIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/Icons';
import { StockBadge } from '../components/StockBadge';

export function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setProducts(await api.listProducts());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el catálogo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 4000);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return products;
    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term),
    );
  }, [products, search]);

  const stats = useMemo(
    () => ({
      references: products.length,
      units: products.reduce((sum, product) => sum + product.stock, 0),
      out: products.filter((product) => product.active && product.stock === 0).length,
    }),
    [products],
  );

  const handleSaved = (saved: Product, mode: 'create' | 'edit') => {
    setProducts((previous) =>
      mode === 'create'
        ? [...previous, saved].sort((a, b) => a.name.localeCompare(b.name, 'es'))
        : previous.map((product) => (product.id === saved.id ? saved : product)),
    );
    setEditing(null);
    setCreating(false);
    setFlash(
      mode === 'create'
        ? `${saved.name} se agregó al catálogo.`
        : `${saved.name} se guardó en la versión v${saved.version}.`,
    );
  };

  return (
    <main className="admin">
      <div className="workspace-head">
        <div>
          <p className="eyebrow">Administración</p>
          <h1>Catálogo y stock</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <PlusIcon size={16} /> Nuevo producto
        </button>
      </div>

      <div className="ledger">
        <div className="ledger-item">
          <span>Referencias</span>
          <strong>{stats.references}</strong>
        </div>
        <div className="ledger-item">
          <span>Unidades en stock</span>
          <strong>{stats.units}</strong>
        </div>
        <div className="ledger-item">
          <span>Agotados activos</span>
          <strong className={stats.out > 0 ? 'is-alert' : ''}>{stats.out}</strong>
        </div>
        <div className="ledger-note">
          Editar guarda una nueva versión. Si el producto cambió desde que lo abriste, se muestra un conflicto 409.
        </div>
      </div>

      {flash && (
        <div className="notice notice--success" role="status">
          <CheckIcon size={18} />
          <span>{flash}</span>
        </div>
      )}

      {error && (
        <div className="notice notice--error" role="alert">
          <AlertIcon />
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            <RefreshIcon /> Reintentar
          </button>
        </div>
      )}

      <section className="panel">
        <div className="panel-toolbar">
          <div className="search-box search-box--sm">
            <SearchIcon size={18} />
            <input
              type="search"
              placeholder="Filtrar por nombre o SKU…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Filtrar productos"
            />
          </div>
          <span className="panel-caption">
            {filtered.length} de {products.length} referencias
          </span>
        </div>

        {loading ? (
          <div className="table-loading">Cargando catálogo…</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state empty-state--panel">
            <h3>No hay productos que coincidan</h3>
            <p>Cambia el filtro o crea una referencia nueva.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table data-table--products">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Producto</th>
                  <th className="num">Precio neto</th>
                  <th>Stock</th>
                  <th>Versión</th>
                  <th>Estado</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => (
                  <tr key={product.id} className={product.active ? '' : 'is-inactive'}>
                    <td>
                      <span className="mono sku">{product.sku}</span>
                    </td>
                    <td>
                      <div className="table-product">
                        <strong>{product.name}</strong>
                        <span>{product.description || 'Sin descripción'}</span>
                      </div>
                    </td>
                    <td className="num mono">{formatMoney(product.price)}</td>
                    <td>
                      <StockBadge stock={product.stock} />
                    </td>
                    <td>
                      <span className="version-chip">v{product.version}</span>
                    </td>
                    <td>
                      <span className={`status-dot${product.active ? ' is-on' : ''}`}>
                        {product.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="cell-action">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditing(product)}
                      >
                        <PencilIcon /> Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {(creating || editing) && (
        <ProductFormModal
          product={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={handleSaved}
        />
      )}
    </main>
  );
}
