import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { api, type RuntimeSelection } from './api/client';
import { AuthProvider, homeFor, useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AdminLayout } from './pages/AdminLayout';
import { AdminProductsPage } from './pages/AdminProductsPage';
import { AdminSalesPage } from './pages/AdminSalesPage';
import { LoginPage } from './pages/LoginPage';
import { PosPage } from './pages/PosPage';

function HomeRedirect() {
  const { session } = useAuth();
  return <Navigate to={session ? homeFor(session.user.role) : '/login'} replace />;
}

function DemoModeNotice({ reason }: { reason?: string }) {
  const [resetError, setResetError] = useState<string | null>(null);

  const reset = () => {
    if (!window.confirm('Se borrarán del navegador las ventas y cambios del demo. ¿Continuar?')) {
      return;
    }
    try {
      api.resetDemoData();
      window.location.reload();
    } catch {
      setResetError('No se pudieron restablecer los datos locales.');
    }
  };

  return (
    <aside className="demo-mode-notice" role="status">
      <div>
        <strong>Modo de demostración local</strong>
        <span>
          {reason ? ` ${reason}` : ''} Los cambios permanecen en este navegador; no se comparten ni
          se respaldan. Los roles demo no ofrecen seguridad real: no ingreses datos personales o
          transacciones reales.
        </span>
        {resetError && <span className="demo-reset-error">{resetError}</span>}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
        Restablecer demo
      </button>
    </aside>
  );
}

export default function App({ runtime }: { runtime: RuntimeSelection }) {
  return (
    <AuthProvider mode={runtime.mode}>
      {runtime.mode === 'demo' && <DemoModeNotice reason={runtime.reason} />}
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/pos"
          element={
            <ProtectedRoute roles={['OPERARIO', 'ADMINISTRADOR']}>
              <PosPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['ADMINISTRADOR']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="productos" replace />} />
          <Route path="productos" element={<AdminProductsPage />} />
          <Route path="ventas" element={<AdminSalesPage />} />
        </Route>
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </AuthProvider>
  );
}
