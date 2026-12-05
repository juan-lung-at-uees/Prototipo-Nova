import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { homeFor, useAuth } from '../auth/AuthContext';
import { Brand } from '../components/Brand';
import { TechBackdrop } from '../components/TechBackdrop';
import { AlertIcon, ArrowRightIcon, StoreIcon, BoxIcon } from '../components/Icons';

type QuickRole = 'OPERARIO' | 'ADMINISTRADOR';

const DEMO: Record<QuickRole, { username: string; password: string }> = {
  OPERARIO: { username: 'operario', password: 'operario123' },
  ADMINISTRADOR: { username: 'admin', password: 'admin123' },
};

export function LoginPage() {
  const { session, login, mode } = useAuth();
  const navigate = useNavigate();
  const [loadingRole, setLoadingRole] = useState<QuickRole | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) navigate(homeFor(session.user.role), { replace: true });
  }, [session, navigate]);

  const signIn = async (user: string, pass: string, role: QuickRole | null) => {
    setError(null);
    if (role) setLoadingRole(role);
    try {
      const nextUser = await login(user, pass);
      navigate(homeFor(nextUser.role), { replace: true });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo iniciar sesión.');
    } finally {
      setLoadingRole(null);
    }
  };

  const handleQuick = (role: QuickRole) => {
    const credentials = DEMO[role];
    void signIn(credentials.username, credentials.password, role);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void signIn(username, password, null);
  };

  return (
    <main className="login">
      <section className="login-identity">
        <TechBackdrop />
        <div className="login-brand">
          <Brand />
          <span className="login-badge">
            <span className="login-badge-dot" aria-hidden="true" />
            TECH RETAIL OS · 2026
          </span>
        </div>

        <div className="login-pitch">
          <p className="eyebrow eyebrow--light">NOVA TECH · SISTEMA DE VENTAS</p>
          <h1>
            Vende tech.
            <br />
            <span>Controla todo.</span>
          </h1>
          <p className="login-lede">
            Punto de venta e inventario para tu catálogo de tecnología. Rápido en el mostrador,
            exacto en el stock y listo para tu próxima app móvil.
          </p>
          <div className="hero-tags">
            <span className="hero-tag">
              <span className="live-dot" aria-hidden="true" />{' '}
              {mode === 'demo' ? 'Stock local' : 'Stock en vivo'}
            </span>
            <span className="hero-tag">{mode === 'demo' ? 'Demo sin conexión' : 'Venta atómica'}</span>
            <span className="hero-tag hero-tag--accent">
              {mode === 'demo' ? 'Sin backend remoto' : 'API para móvil'}
            </span>
          </div>
        </div>

        <div className="demo-ticket" aria-label="Credenciales de demostración">
          <div className="demo-ticket-head">
            <span>NOVA · ACCESO DEMO</span>
            <span>CAJA 01</span>
          </div>
          <div className="demo-ticket-row">
            <span className="demo-ticket-role">OPERARIO</span>
            <code>operario / operario123</code>
          </div>
          <div className="demo-ticket-row">
            <span className="demo-ticket-role">ADMIN</span>
            <code>admin / admin123</code>
          </div>
          <div className="demo-ticket-foot">
            <span>{mode === 'demo' ? 'Datos locales' : 'Stock en vivo'}</span>
            <span>2 roles</span>
            <span>10 productos</span>
          </div>
          <div className="barcode" aria-hidden="true" />
        </div>
      </section>

      <section className="login-panel">
        <div className="login-panel-inner">
          <p className="eyebrow">Bienvenido de vuelta</p>
          <h2>Abre tu turno</h2>
          <p className="muted">
            Entra con un toque al modo de demostración o usa tu usuario y contraseña.
          </p>

          <div className="role-grid">
            <button
              type="button"
              className="role-card role-card--operario"
              onClick={() => handleQuick('OPERARIO')}
              disabled={loadingRole !== null}
            >
              <span className="role-card-icon">
                <StoreIcon size={22} />
              </span>
              <span className="role-card-text">
                <strong>Entrar como operario</strong>
                <small>Vender y consultar disponibilidad</small>
              </span>
              <span className="role-card-arrow">
                {loadingRole === 'OPERARIO' ? <span className="spinner" /> : <ArrowRightIcon />}
              </span>
            </button>

            <button
              type="button"
              className="role-card role-card--admin"
              onClick={() => handleQuick('ADMINISTRADOR')}
              disabled={loadingRole !== null}
            >
              <span className="role-card-icon">
                <BoxIcon size={22} />
              </span>
              <span className="role-card-text">
                <strong>Entrar como administrador</strong>
                <small>Catálogo, precios, stock y ventas</small>
              </span>
              <span className="role-card-arrow">
                {loadingRole === 'ADMINISTRADOR' ? <span className="spinner" /> : <ArrowRightIcon />}
              </span>
            </button>
          </div>

          {error && (
            <div className="notice notice--error" role="alert">
              <AlertIcon />
              <span>{error}</span>
            </div>
          )}

          <div className="login-divider">
            <span>o ingresa manualmente</span>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>Usuario</span>
              <input
                type="text"
                autoComplete="username"
                placeholder="operario"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
                minLength={3}
              />
            </label>
            <label className="field">
              <span>Contraseña</span>
              <input
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={6}
              />
            </label>
            <button type="submit" className="btn btn-primary btn-block" disabled={loadingRole !== null}>
              Entrar al mostrador
            </button>
          </form>

          <p className="login-footnote">
            {mode === 'demo'
              ? 'Las cuentas y los permisos son solo demostrativos en este navegador; no equivalen a autenticación real.'
              : 'La API valida el rol en cada solicitud. Un operario no puede administrar el catálogo.'}
          </p>
        </div>
      </section>
    </main>
  );
}
