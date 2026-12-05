import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { Product, Sale } from '../api/types';
import { formatMoney, useAuth } from '../auth/AuthContext';
import { AppHeader } from '../components/AppHeader';
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  MinusIcon,
  PlusIcon,
  ReceiptIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
  XIcon,
} from '../components/Icons';
import { StockBadge } from '../components/StockBadge';

interface CartLine {
  productId: string;
  quantity: number;
}

const ADMIN_NAV = [
  { to: '/admin/productos', label: 'Catálogo' },
  { to: '/pos', label: 'Mostrador' },
  { to: '/admin/ventas', label: 'Ventas' },
];

const TAX_RATE = 15;

export function PosPage() {
  const { session, mode } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [onlyStock, setOnlyStock] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState('');
  const [shipping, setShipping] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saleError, setSaleError] = useState<ApiError | null>(null);
  const [lastSale, setLastSale] = useState<Sale | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const hintTimer = useRef<number | undefined>(undefined);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.listProducts({ active: true });
      setProducts(data);
      setCart((previous) =>
        previous
          .map((line) => {
            const product = data.find((item) => item.id === line.productId);
            if (!product) return null;
            return { ...line, quantity: Math.min(line.quantity, product.stock) };
          })
          .filter((line): line is CartLine => line !== null && line.quantity > 0),
      );
    } catch (caught) {
      setLoadError(
        caught instanceof ApiError ? caught.message : 'No se pudo cargar el catálogo.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(hintTimer.current);
  }, []);

  const showHint = (message: string) => {
    setHint(message);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), 2600);
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products
      .filter((product) => (onlyStock ? product.stock > 0 : true))
      .filter(
        (product) =>
          !term ||
          product.name.toLowerCase().includes(term) ||
          product.sku.toLowerCase().includes(term),
      )
      .sort((a, b) => {
        const stockOrder = Number(b.stock > 0) - Number(a.stock > 0);
        return stockOrder !== 0 ? stockOrder : a.name.localeCompare(b.name, 'es');
      });
  }, [products, search, onlyStock]);

  const lines = useMemo(
    () =>
      cart
        .map((line) => {
          const product = products.find((item) => item.id === line.productId);
          return product ? { ...line, product } : null;
        })
        .filter((line): line is CartLine & { product: Product } => line !== null),
    [cart, products],
  );

  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotalCents = lines.reduce(
    (sum, line) => sum + Math.round(line.product.price * 100) * line.quantity,
    0,
  );
  const shippingCents = Math.max(0, Math.round((Number(shipping) || 0) * 100));
  const taxCents = Math.round(((subtotalCents + shippingCents) * TAX_RATE) / 100);
  const totalCents = subtotalCents + shippingCents + taxCents;

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      showHint(`${product.name} no tiene stock disponible.`);
      return;
    }
    setLastSale(null);
    setSaleError(null);
    setCart((previous) => {
      const existing = previous.find((line) => line.productId === product.id);
      if (!existing) return [...previous, { productId: product.id, quantity: 1 }];
      if (existing.quantity >= product.stock) {
        showHint(`Solo hay ${product.stock} unidades de ${product.name}.`);
        return previous;
      }
      return previous.map((line) =>
        line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line,
      );
    });
  };

  const changeQuantity = (productId: string, delta: number) => {
    const product = products.find((item) => item.id === productId);
    if (!product) return;
    setCart((previous) =>
      previous
        .map((line) => {
          if (line.productId !== productId) return line;
          const next = Math.min(line.quantity + delta, product.stock);
          return { ...line, quantity: next };
        })
        .filter((line) => line.quantity > 0),
    );
  };

  const removeLine = (productId: string) => {
    setCart((previous) => previous.filter((line) => line.productId !== productId));
  };

  const handleSearchEnter = () => {
    const firstAvailable = filtered.find((product) => product.stock > 0);
    if (firstAvailable) {
      addToCart(firstAvailable);
      setSearch('');
    }
  };

  const registerSale = async () => {
    if (lines.length === 0 || submitting) return;
    setSubmitting(true);
    setSaleError(null);
    try {
      const sale = await api.registerSale({
        customerName: customer.trim() || undefined,
        shippingAmount: shippingCents / 100,
        items: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
      });
      setLastSale(sale);
      setCart([]);
      setCustomer('');
      setShipping('');
      await loadProducts();
    } catch (caught) {
      const error =
        caught instanceof ApiError ? caught : new ApiError(0, 'No se pudo registrar la venta.');
      setSaleError(error);
      if (error.code === 'STOCK_INSUFICIENTE') await loadProducts();
    } finally {
      setSubmitting(false);
    }
  };

  const today = new Intl.DateTimeFormat('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <div className="app-shell">
      <AppHeader nav={session?.user.role === 'ADMINISTRADOR' ? ADMIN_NAV : []} />
      <main className="pos">
        <div className="workspace-head">
          <div>
            <p className="eyebrow">Punto de venta</p>
            <h1>Mostrador</h1>
          </div>
          <div className="workspace-meta">
            <span className={mode === 'demo' ? 'demo-dot' : 'live-dot'} aria-hidden="true" />
            <span>{mode === 'demo' ? 'Stock local' : 'Stock en vivo'}</span>
            <span className="meta-divider">/</span>
            <span>{today}</span>
          </div>
        </div>

        <div className="pos-grid">
          <section className="catalog" aria-label="Catálogo disponible">
            <div className="catalog-toolbar">
              <div className="search-box">
                <SearchIcon />
                <input
                  ref={searchRef}
                  type="search"
                  placeholder="Busca por nombre o SKU…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleSearchEnter();
                    }
                  }}
                  aria-label="Buscar productos"
                />
                {search && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => {
                      setSearch('');
                      searchRef.current?.focus();
                    }}
                    aria-label="Limpiar búsqueda"
                  >
                    <XIcon size={14} />
                  </button>
                )}
              </div>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={onlyStock}
                  onChange={(event) => setOnlyStock(event.target.checked)}
                />
                <span className="toggle-track" aria-hidden="true" />
                <span>Solo con stock</span>
              </label>
            </div>

            <div className="catalog-caption">
              <span>
                {filtered.length} {filtered.length === 1 ? 'producto' : 'productos'}
                {search.trim() && ` para “${search.trim()}”`}
              </span>
              <span className="caption-hint">Enter agrega el primero disponible</span>
            </div>

            {loadError && (
              <div className="notice notice--error" role="alert">
                <AlertIcon />
                <span>{loadError}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadProducts()}>
                  <RefreshIcon /> Reintentar
                </button>
              </div>
            )}

            {loading ? (
              <div className="shelf-grid" aria-hidden="true">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div className="shelf-card shelf-card--skeleton" key={index} />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">
                  <SearchIcon size={26} />
                </span>
                <h3>Sin resultados</h3>
                <p>Prueba con otro nombre o SKU, o desactiva el filtro de stock.</p>
              </div>
            ) : (
              <div className="shelf-grid">
                {filtered.map((product) => {
                  const inCart = cart.find((line) => line.productId === product.id)?.quantity ?? 0;
                  return (
                    <button
                      type="button"
                      key={product.id}
                      className={`shelf-card${product.stock <= 0 ? ' is-out' : ''}`}
                      onClick={() => addToCart(product)}
                      disabled={product.stock <= 0}
                      aria-label={`Agregar ${product.name} al ticket`}
                    >
                      <span className="shelf-top">
                        <span className="sku">{product.sku}</span>
                        <StockBadge stock={product.stock} />
                      </span>
                      <span className="shelf-name">{product.name}</span>
                      <span className="shelf-bottom">
                        <span className="shelf-price">{formatMoney(product.price)}</span>
                        <span className="shelf-add" aria-hidden="true">
                          {inCart > 0 ? <span className="in-cart">{inCart}</span> : <PlusIcon size={16} />}
                        </span>
                      </span>
                      <span className="barcode barcode--mini" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="ticket-wrap" aria-label="Ticket de venta">
            <div className="ticket">
              <div className="ticket-head">
                <div>
                  <span className="ticket-kicker">
                    <ReceiptIcon size={14} /> Ticket de venta
                  </span>
                  <h2>Nova · Caja 01</h2>
                </div>
                <span className="ticket-status">{lastSale ? 'PAGADO' : 'BORRADOR'}</span>
              </div>

              {lastSale ? (
                <div className="ticket-success">
                  <span className="success-badge">
                    <CheckIcon size={30} />
                  </span>
                  <p className="eyebrow">Venta registrada</p>
                  <h3>{formatMoney(lastSale.total)}</h3>
                  <p className="success-meta">
                    Folio {lastSale.id.slice(0, 8).toUpperCase()} ·{' '}
                    {lastSale.items.reduce((sum, item) => sum + item.quantity, 0)} artículos
                  </p>
                  <div className="success-breakdown">
                    <div>
                      <span>Subtotal</span>
                      <span>{formatMoney(lastSale.subtotal)}</span>
                    </div>
                    <div>
                      <span>Despacho / flete</span>
                      <span>{formatMoney(lastSale.shippingAmount)}</span>
                    </div>
                    <div>
                      <span>IVA {lastSale.taxRate}%</span>
                      <span>{formatMoney(lastSale.taxAmount)}</span>
                    </div>
                  </div>
                  <p className="muted small">
                    Atendido por {lastSale.seller.fullName}. El stock ya está descontado.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    onClick={() => {
                      setLastSale(null);
                      searchRef.current?.focus();
                    }}
                  >
                    Nueva venta
                  </button>
                </div>
              ) : (
                <>
                  <label className="ticket-customer">
                    <span>Cliente</span>
                    <input
                      type="text"
                      placeholder="Consumidor final"
                      value={customer}
                      onChange={(event) => setCustomer(event.target.value)}
                      maxLength={120}
                    />
                  </label>

                  <label className="ticket-shipping">
                    <span>Despacho / flete (opcional)</span>
                    <div className="money-field">
                      <span aria-hidden="true">$</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={shipping}
                        onChange={(event) => setShipping(event.target.value)}
                        aria-label="Valor de despacho o flete"
                      />
                    </div>
                    <small className="ticket-shipping-hint">
                      Déjalo en 0 si el cliente retira en tienda.
                    </small>
                  </label>

                  <div className="ticket-items">
                    {lines.length === 0 ? (
                      <div className="ticket-empty">
                        <ReceiptIcon size={24} />
                        <p>El ticket está vacío.</p>
                        <span>Toca un producto del catálogo para empezar.</span>
                      </div>
                    ) : (
                      lines.map((line) => (
                        <div className="ticket-line" key={line.productId}>
                          <div className="ticket-line-info">
                            <strong>{line.product.name}</strong>
                            <span>
                              {formatMoney(line.product.price)} · {line.product.stock} disp.
                            </span>
                          </div>
                          <div className="stepper">
                            <button
                              type="button"
                              onClick={() => changeQuantity(line.productId, -1)}
                              aria-label={`Quitar una unidad de ${line.product.name}`}
                            >
                              <MinusIcon size={13} />
                            </button>
                            <span>{line.quantity}</span>
                            <button
                              type="button"
                              onClick={() => changeQuantity(line.productId, 1)}
                              aria-label={`Agregar una unidad de ${line.product.name}`}
                              disabled={line.quantity >= line.product.stock}
                            >
                              <PlusIcon size={13} />
                            </button>
                          </div>
                          <span className="ticket-line-subtotal">
                            {formatMoney((Math.round(line.product.price * 100) * line.quantity) / 100)}
                          </span>
                          <button
                            type="button"
                            className="ticket-remove"
                            onClick={() => removeLine(line.productId)}
                            aria-label={`Eliminar ${line.product.name} del ticket`}
                          >
                            <TrashIcon size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="ticket-totals">
                    <div>
                      <span>Artículos</span>
                      <strong>{itemCount}</strong>
                    </div>
                    <div>
                      <span>Subtotal</span>
                      <strong>{formatMoney(subtotalCents / 100)}</strong>
                    </div>
                    <div>
                      <span>Despacho / flete</span>
                      <strong>{formatMoney(shippingCents / 100)}</strong>
                    </div>
                    <div>
                      <span>IVA {TAX_RATE}%</span>
                      <strong>{formatMoney(taxCents / 100)}</strong>
                    </div>
                    <div className="ticket-total">
                      <span>Total</span>
                      <strong>{formatMoney(totalCents / 100)}</strong>
                    </div>
                  </div>

                  {saleError && (
                    <div className="notice notice--error notice--ticket" role="alert">
                      <AlertIcon />
                      <div>
                        <strong>
                          {saleError.code === 'STOCK_INSUFICIENTE'
                            ? 'No alcanzó el stock'
                            : 'Venta rechazada'}
                        </strong>
                        <span>{saleError.message}</span>
                        {saleError.details?.map((detail) => (
                          <span key={detail.productId} className="notice-detail">
                            {detail.productName}: pediste {detail.requested}, hay {detail.available}.
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn btn-primary btn-block btn-cobrar"
                    onClick={() => void registerSale()}
                    disabled={lines.length === 0 || submitting}
                  >
                    {submitting ? (
                      <>
                        <span className="spinner spinner--light" /> Registrando…
                      </>
                    ) : (
                      <>
                        Registrar venta <ArrowRightIcon />
                      </>
                    )}
                  </button>
                  <p className="ticket-note">
                    Precios sin IVA. IVA {TAX_RATE}% sobre productos + despacho. El flete es
                    manual y opcional: se suma al total solo si tiene valor.{' '}
                    {mode === 'demo'
                      ? 'El demo actualiza el stock localmente; no ofrece garantías ACID ni control de concurrencia.'
                      : 'Una sola transacción verifica y descuenta el stock; si no alcanza, no se registra nada.'}
                  </p>
                  <div className="barcode" aria-hidden="true" />
                </>
              )}
            </div>
            <p className="ticket-footnote">
              Sesión: {session?.user.fullName} · {session?.user.role}
            </p>
          </aside>
        </div>
      </main>

      {hint && (
        <div className="toast" role="status">
          <AlertIcon size={16} /> {hint}
        </div>
      )}
    </div>
  );
}
