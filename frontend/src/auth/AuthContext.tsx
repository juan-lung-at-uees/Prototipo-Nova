import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, SESSION_KEY, type RuntimeSelection } from '../api/client';
import { DEMO_SESSION_KEY } from '../api/demo-store';
import { ApiError } from '../api/errors';
import type { Role, Session, User } from '../api/types';

interface AuthContextValue {
  mode: RuntimeSelection['mode'];
  session: Session | null;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readSession(mode: RuntimeSelection['mode']): Session | null {
  try {
    const raw =
      mode === 'demo'
        ? sessionStorage.getItem(DEMO_SESSION_KEY)
        : localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    return parsed.accessToken && parsed.user ? parsed : null;
  } catch {
    return null;
  }
}

export function AuthProvider({
  children,
  mode,
}: {
  children: ReactNode;
  mode: RuntimeSelection['mode'];
}) {
  const [session, setSession] = useState<Session | null>(() => readSession(mode));

  const login = useCallback(async (username: string, password: string) => {
    const next = await api.login(username, password);
    try {
      if (mode === 'demo') sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(next));
      else localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } catch {
      throw new ApiError(0, 'No se pudo guardar la sesión en el almacenamiento del navegador.');
    }
    setSession(next);
    return next.user;
  }, [mode]);

  const logout = useCallback(() => {
    if (mode === 'demo') sessionStorage.removeItem(DEMO_SESSION_KEY);
    else localStorage.removeItem(SESSION_KEY);
    setSession(null);
  }, [mode]);

  const value = useMemo(() => ({ mode, session, login, logout }), [mode, session, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return context;
}

export function homeFor(role: Role): string {
  return role === 'ADMINISTRADOR' ? '/admin/productos' : '/pos';
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(value);
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
