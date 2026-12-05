import { ApiError } from './errors';
import type { Product, ProductInput, Sale, Session, User } from './types';

export const DEMO_STATE_KEY = 'nova.demo.state.v1';
export const DEMO_SESSION_KEY = 'nova.demo.session';

interface DemoState {
  version: 1;
  products: Product[];
  sales: Sale[];
}

const DEMO_USERS: Array<{ username: string; password: string; user: User }> = [
  {
    username: 'admin',
    password: 'admin123',
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      username: 'admin',
      fullName: 'Ana Torres',
      role: 'ADMINISTRADOR',
    },
  },
  {
    username: 'operario',
    password: 'operario123',
    user: {
      id: '00000000-0000-4000-8000-000000000002',
      username: 'operario',
      fullName: 'Luis Mera',
      role: 'OPERARIO',
    },
  },
];

const PRODUCT_SEED: Array<[string, string, string, number, number]> = [
  ['NOVA-001', 'Notebook Nova Air 14"', 'Ryzen 7, 16 GB RAM, SSD 512 GB, pantalla 2.8K.', 899, 12],
  ['NOVA-002', 'Mouse inalámbrico Nova Click', 'Silencioso, 2.4 GHz + Bluetooth, batería recargable.', 24.9, 40],
  ['NOVA-003', 'Teclado mecánico Nova Keys 75', 'Switches táctiles, hot-swap y RGB blanco.', 89.5, 15],
  ['NOVA-004', 'Monitor Nova View 27" QHD', 'IPS 165 Hz, USB-C 65 W, altura ajustable.', 329, 12],
  ['NOVA-005', 'Audífonos Nova Pods Pro', 'Cancelación activa, estuche de carga, 30 h.', 59.9, 24],
  ['NOVA-006', 'Webcam Nova Cam Full HD', '1080p 60 fps, micrófono dual y obturador físico.', 45, 18],
  ['NOVA-007', 'Hub USB-C Nova Link 7 en 1', 'HDMI 4K, USB 3.0, lector SD y PD 100 W.', 39.9, 9],
  ['NOVA-008', 'SSD NVMe Nova Drive 1 TB', 'PCIe 4.0, lectura 7.000 MB/s, disipador.', 109, 7],
  ['NOVA-009', 'Cargador GaN Nova Charge 65 W', 'Dos puertos USB-C, plegable, carga rápida.', 34.5, 0],
  ['NOVA-010', 'Base refrigerante Nova Cool', 'Doble ventilador, 5 alturas, laptops de 15".', 29.9, 11],
];

function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false;
  const product = value as Product;
  return (
    typeof product.id === 'string' &&
    typeof product.sku === 'string' &&
    typeof product.name === 'string' &&
    typeof product.description === 'string' &&
    typeof product.price === 'number' &&
    typeof product.stock === 'number' &&
    typeof product.version === 'number' &&
    typeof product.active === 'boolean' &&
    typeof product.createdAt === 'string' &&
    typeof product.updatedAt === 'string'
  );
}

function isSale(value: unknown): value is Sale {
  if (!value || typeof value !== 'object') return false;
  const sale = value as Sale;
  return (
    typeof sale.id === 'string' &&
    typeof sale.customerName === 'string' &&
    typeof sale.subtotal === 'number' &&
    typeof sale.taxRate === 'number' &&
    typeof sale.taxAmount === 'number' &&
    typeof sale.shippingAmount === 'number' &&
    typeof sale.total === 'number' &&
    typeof sale.status === 'string' &&
    typeof sale.createdAt === 'string' &&
    Boolean(sale.seller && Array.isArray(sale.items))
  );
}

function isDemoState(value: unknown): value is DemoState {
  if (!value || typeof value !== 'object') return false;
  const state = value as DemoState;
  return (
    state.version === 1 &&
    Array.isArray(state.products) &&
    state.products.every(isProduct) &&
    Array.isArray(state.sales) &&
    state.sales.every(isSale)
  );
}

function initialState(): DemoState {
  const now = new Date().toISOString();
  return {
    version: 1,
    products: PRODUCT_SEED.map(([sku, name, description, price, stock], index) => ({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      sku,
      name,
      description,
      price,
      stock,
      version: 1,
      active: true,
      createdAt: now,
      updatedAt: now,
    })),
    sales: [],
  };
}

function readState(): DemoState {
  let raw: string | null;
  try {
    raw = localStorage.getItem(DEMO_STATE_KEY);
  } catch {
    throw new ApiError(0, 'El navegador no permite acceder al almacenamiento local.');
  }

  if (raw === null) {
    const state = initialState();
    writeState(state);
    return state;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(
      500,
      'Los datos locales del demo están dañados. Usa “Restablecer demo” para inicializarlos de nuevo.',
      { code: 'DEMO_STATE_CORRUPT' },
    );
  }

  if (!isDemoState(parsed)) {
    throw new ApiError(
      500,
      'Los datos locales del demo no son compatibles. Usa “Restablecer demo” para inicializarlos de nuevo.',
      { code: 'DEMO_STATE_INVALID' },
    );
  }

  return parsed;
}

function writeState(state: DemoState): void {
  try {
    localStorage.setItem(DEMO_STATE_KEY, JSON.stringify(state));
  } catch {
    throw new ApiError(507, 'No se pudieron guardar los cambios en el almacenamiento local.');
  }
}

export function initializeDemoStore(): void {
  readState();
}

export function loginDemo(username: string, password: string): Session {
  const found = DEMO_USERS.find(
    (entry) => entry.username === username.trim().toLowerCase() && entry.password === password,
  );
  if (!found) throw new ApiError(401, 'Usuario o contraseña incorrectos.');
  return { accessToken: 'demo-local', user: found.user };
}

export function listDemoProducts(params: { search?: string; active?: boolean } = {}): Product[] {
  const term = params.search?.trim().toLowerCase();
  return readState().products.filter(
    (product) =>
      (params.active === undefined || product.active === params.active) &&
      (!term || product.name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term)),
  );
}

function validateProductInput(input: ProductInput): void {
  if (!input.sku?.trim() || !input.name?.trim()) {
    throw new ApiError(400, 'El SKU y el nombre del producto son obligatorios.');
  }
  if (!Number.isFinite(input.price) || input.price < 0) {
    throw new ApiError(400, 'El precio debe ser un número mayor o igual a 0.');
  }
  if (!Number.isInteger(input.stock) || input.stock < 0) {
    throw new ApiError(400, 'El stock debe ser un entero mayor o igual a 0.');
  }
}

export function createDemoProduct(input: ProductInput): Product {
  validateProductInput(input);
  const state = readState();
  const sku = input.sku.trim().toUpperCase();
  if (state.products.some((product) => product.sku.toUpperCase() === sku)) {
    throw new ApiError(409, 'Ya existe un producto con ese SKU.', { code: 'SKU_DUPLICADO' });
  }
  const now = new Date().toISOString();
  const product: Product = {
    id: crypto.randomUUID(),
    sku,
    name: input.name.trim(),
    description: input.description?.trim() ?? '',
    price: Math.round(input.price * 100) / 100,
    stock: input.stock,
    version: 1,
    active: input.active ?? true,
    createdAt: now,
    updatedAt: now,
  };
  writeState({ ...state, products: [...state.products, product] });
  return product;
}

export function updateDemoProduct(
  id: string,
  input: Partial<ProductInput> & { version: number },
): Product {
  const state = readState();
  const current = state.products.find((product) => product.id === id);
  if (!current) throw new ApiError(404, 'No se encontró el producto.');
  if (current.version !== input.version) {
    throw new ApiError(409, 'El producto cambió desde que lo abriste.', {
      code: 'CONFLICTO_DE_VERSION',
      currentProduct: current,
    });
  }

  const nextInput: ProductInput = {
    sku: input.sku ?? current.sku,
    name: input.name ?? current.name,
    description: input.description ?? current.description,
    price: input.price ?? current.price,
    stock: input.stock ?? current.stock,
    active: input.active ?? current.active,
  };
  validateProductInput(nextInput);
  const sku = nextInput.sku.trim().toUpperCase();
  if (state.products.some((product) => product.id !== id && product.sku.toUpperCase() === sku)) {
    throw new ApiError(409, 'Ya existe un producto con ese SKU.', { code: 'SKU_DUPLICADO' });
  }

  const updated: Product = {
    ...current,
    sku,
    name: nextInput.name.trim(),
    description: nextInput.description?.trim() ?? '',
    price: Math.round(nextInput.price * 100) / 100,
    stock: nextInput.stock,
    active: nextInput.active ?? true,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  };
  writeState({
    ...state,
    products: state.products.map((product) => (product.id === id ? updated : product)),
  });
  return updated;
}

export function registerDemoSale(
  seller: User,
  input: {
    customerName?: string;
    shippingAmount?: number;
    items: Array<{ productId: string; quantity: number }>;
  },
): Sale {
  const state = readState();
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new ApiError(400, 'La cantidad de cada producto debe ser un entero positivo.');
    }
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }
  if (quantities.size === 0) throw new ApiError(400, 'Agrega al menos un producto a la venta.');

  const products = [...quantities.entries()].map(([productId, quantity]) => {
    const product = state.products.find((entry) => entry.id === productId && entry.active);
    if (!product) {
      throw new ApiError(400, 'Uno o más productos no existen o están inactivos.', {
        code: 'PRODUCTO_NO_DISPONIBLE',
      });
    }
    return { product, quantity };
  });
  const insufficient = products
    .filter(({ product, quantity }) => quantity > product.stock)
    .map(({ product, quantity }) => ({
      productId: product.id,
      productName: product.name,
      requested: quantity,
      available: product.stock,
    }));
  if (insufficient.length > 0) {
    throw new ApiError(
      409,
      `Stock insuficiente para ${insufficient[0].productName}: pediste ${insufficient[0].requested} y hay ${insufficient[0].available}. No se registró la venta ni se descontó stock.`,
      { code: 'STOCK_INSUFICIENTE', details: insufficient },
    );
  }

  const shippingAmount = input.shippingAmount ?? 0;
  if (!Number.isFinite(shippingAmount) || shippingAmount < 0) {
    throw new ApiError(400, 'El valor de despacho debe ser un número mayor o igual a 0.');
  }
  const items = products.map(({ product, quantity }) => {
    const unitCents = Math.round(product.price * 100);
    return {
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice: unitCents / 100,
      subtotal: (unitCents * quantity) / 100,
    };
  });
  const subtotalCents = items.reduce((sum, item) => sum + Math.round(item.subtotal * 100), 0);
  const shippingCents = Math.round(shippingAmount * 100);
  const taxCents = Math.round(((subtotalCents + shippingCents) * 15) / 100);
  const now = new Date().toISOString();
  const sale: Sale = {
    id: crypto.randomUUID(),
    customerName: input.customerName?.trim() || 'Consumidor final',
    subtotal: subtotalCents / 100,
    taxRate: 15,
    taxAmount: taxCents / 100,
    shippingAmount: shippingCents / 100,
    total: (subtotalCents + shippingCents + taxCents) / 100,
    status: 'COMPLETADA',
    createdAt: now,
    seller: { id: seller.id, username: seller.username, fullName: seller.fullName },
    items,
  };
  const updatedProducts = state.products.map((product) => {
    const sold = quantities.get(product.id);
    return sold === undefined
      ? product
      : {
          ...product,
          stock: product.stock - sold,
          version: product.version + 1,
          updatedAt: now,
        };
  });
  writeState({ ...state, products: updatedProducts, sales: [sale, ...state.sales].slice(0, 200) });
  return sale;
}

export function listDemoSales(): Sale[] {
  return readState().sales.slice(0, 200);
}

export function resetDemoStore(): void {
  try {
    localStorage.removeItem(DEMO_STATE_KEY);
    sessionStorage.removeItem(DEMO_SESSION_KEY);
  } catch {
    throw new ApiError(0, 'No se pudieron borrar los datos locales del demo.');
  }
}
