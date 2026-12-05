import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { initializeApi } from './api/client';
import { resetDemoStore } from './api/demo-store';
import { ApiError } from './api/errors';
import './styles.css';

function StartupFailure({ error }: { error: unknown }) {
  const [resetError, setResetError] = useState<string | null>(null);
  const canReset =
    error instanceof ApiError &&
    (error.code === 'DEMO_STATE_CORRUPT' || error.code === 'DEMO_STATE_INVALID');

  const reset = () => {
    try {
      resetDemoStore();
      window.location.reload();
    } catch {
      setResetError('No se pudieron borrar los datos locales.');
    }
  };

  return (
    <div className="startup-status startup-status--error" role="alert">
      <p>
        No se pudo iniciar la aplicación:{' '}
        {error instanceof Error ? error.message : 'error desconocido.'}
      </p>
      {canReset && (
        <button type="button" className="btn btn-ghost" onClick={reset}>
          Restablecer datos locales
        </button>
      )}
      {resetError && <p>{resetError}</p>}
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('No se encontró el elemento raíz de la aplicación.');

const root = createRoot(rootElement);
root.render(<p className="startup-status">Verificando conexión y preparando la demostración…</p>);

void initializeApi()
  .then((runtime) => {
    root.render(
      <StrictMode>
        <HashRouter>
          <App runtime={runtime} />
        </HashRouter>
      </StrictMode>,
    );
  })
  .catch((caught: unknown) => {
    root.render(<StartupFailure error={caught} />);
  });
