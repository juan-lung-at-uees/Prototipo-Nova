import type { Product, ProductInput, Sale, Session, User } from './types';
import { ApiError } from './errors';
import {
  createDemoProduct,
  DEMO_SESSION_KEY,
  initializeDemoStore,
  listDemoProducts,
  listDemoSales,
  loginDemo,
  registerDemoSale,
  resetDemoStore,
  updateDemoProduct,
} from './demo-store';

export { ApiError } from './errors';
export const SESSION_KEY = 'nova.session';

const API_URL = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
let runtimeMode: RuntimeSelection['mode'] | null = null;

export interface RuntimeSelection {
  mode: 'backend' | 'demo';
  reason?: string;
}

export async function initializeApi(): Promise<RuntimeSelection> {
  const forceDemo = import.meta.env.VITE_DEMO_MODE === 'true';
  if (forceDemo || !API_URL) {
    initializeDemoStore();
    runtimeMode = 'demo';
    return {
      mode: 'demo',
      reason: forceDemo
        ? 'VITE_DEMO_MODE activa la demostración local.'
        : 'No se configuró VITE_API_URL.',
    };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${API_URL}/health`, { signal: controller.signal });
    if (!response.ok) throw new Error('La comprobación de salud de la API falló.');
    runtimeMode = 'backend';
    return { mode: 'backend' };
  } catch {
    initializeDemoStore();
    runtimeMode = 'demo';
    return {
      mode: 'demo',
      reason: 'La API no respondió al iniciar; esta pestaña usará datos locales hasta recargar.',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

function currentMode(): RuntimeSelection['mode'] {
  if (!runtimeMode) throw new ApiError(503, 'La aplicación todavía no terminó de inicializar.');
  return runtimeMode;
}

function readToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return (JSON.parse(raw) as Session).accessToken ?? null;
  } catch {
    return null;
  }
}

function readDemoSession(): Session {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(DEMO_SESSION_KEY);
  } catch {
    throw new ApiError(0, 'El navegador no permite acceder a la sesión local del demo.');
  }
  if (!raw) throw new ApiError(401, 'Inicia sesión para continuar.');
  try {
    const session = JSON.parse(raw) as Session;
    if (session.accessToken && session.user) return session;
  } catch {
    throw new ApiError(401, 'La sesión local del demo no es válida. Inicia sesión de nuevo.');
  }
  throw new ApiError(401, 'La sesión local del demo no es válida. Inicia sesión de nuevo.');
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!API_URL) throw new ApiError(0, 'VITE_API_URL no está configurado.');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.auth !== false) {
    const token = readToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'No se pudo contactar al servidor. Revisa que el backend esté encendido.');
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const body = payload as
      | {
          message?: string | string[];
          code?: string;
          details?: ApiError['details'];
          currentProduct?: Product;
        }
      | null;
    const message = Array.isArray(body?.message)
      ? body.message.join(' ')
      : body?.message ?? 'La operación no se pudo completar.';
    throw new ApiError(response.status, message, {
      code: body?.code,
      details: body?.details,
      currentProduct: body?.currentProduct,
    });
  }

  return payload as T;
}

export const api = {
  resetDemoData(): void {
    if (currentMode() !== 'demo') {
      throw new ApiError(400, 'El restablecimiento solo está disponible en modo demo local.');
    }
    resetDemoStore();
  },

  login(username: string, password: string): Promise<Session> {
    if (currentMode() === 'demo') return Promise.resolve(loginDemo(username, password));
    return request<Session>('/auth/login', {
      method: 'POST',
      body: { username, password },
      auth: false,
    });
  },

  me(): Promise<User> {
    if (currentMode() === 'demo') return Promise.resolve(readDemoSession().user);
    return request<User>('/auth/me');
  },

  listProducts(params: { search?: string; active?: boolean } = {}): Promise<Product[]> {
    if (currentMode() === 'demo') return Promise.resolve(listDemoProducts(params));
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.active !== undefined) query.set('active', String(params.active));
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<Product[]>(`/products${suffix}`);
  },

  createProduct(input: ProductInput): Promise<Product> {
    if (currentMode() === 'demo') return Promise.resolve(createDemoProduct(input));
    return request<Product>('/products', { method: 'POST', body: input });
  },

  updateProduct(
    id: string,
    input: Partial<ProductInput> & { version: number },
  ): Promise<Product> {
    if (currentMode() === 'demo') return Promise.resolve(updateDemoProduct(id, input));
    return request<Product>(`/products/${id}`, { method: 'PATCH', body: input });
  },

  registerSale(input: {
    customerName?: string;
    shippingAmount?: number;
    items: Array<{ productId: string; quantity: number }>;
  }): Promise<Sale> {
    if (currentMode() === 'demo') {
      return Promise.resolve(registerDemoSale(readDemoSession().user, input));
    }
    return request<Sale>('/sales', { method: 'POST', body: input });
  },

  listSales(): Promise<Sale[]> {
    if (currentMode() === 'demo') {
      readDemoSession();
      return Promise.resolve(listDemoSales());
    }
    return request<Sale[]>('/sales');
  },
};
