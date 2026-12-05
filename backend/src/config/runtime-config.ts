const DEFAULT_DEVELOPMENT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

const DEMO_JWT_SECRETS = new Set([
  'cambia-con-un-secret-aleatorio-de-al-menos-32-caracteres',
  'replace-this-with-a-random-secret-of-at-least-32-chars',
  'nova-test-secret-at-least-thirty-two-characters',
]);

const DEVELOPMENT_DATABASE_URL = 'postgres://nova:nova@localhost:5432/comercial_nova';

export function resolveCorsOrigins(nodeEnv: string | undefined, configured?: string): string[] {
  if (nodeEnv === 'production' && !configured?.trim()) {
    throw new Error('CORS_ORIGIN es obligatorio en producción.');
  }

  const origins = (configured?.trim() || DEFAULT_DEVELOPMENT_CORS_ORIGINS.join(','))
    .split(',')
    .map((origin) => origin.trim());

  if (origins.some((origin) => !origin)) {
    throw new Error('CORS_ORIGIN contiene un origen vacío.');
  }

  if (nodeEnv === 'production') {
    for (const origin of origins) {
      if (origin === '*') {
        throw new Error('CORS_ORIGIN no puede incluir * en producción.');
      }

      let parsed: URL;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error('Cada origen CORS productivo debe ser una URL válida.');
      }

      const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
      const isLoopbackIpv4 = /^127(?:\.\d{1,3}){3}$/.test(hostname);
      const isLocalhost =
        hostname === 'localhost' ||
        hostname.endsWith('.localhost') ||
        isLoopbackIpv4 ||
        hostname === '[::1]';

      if (parsed.protocol !== 'https:' || parsed.origin !== origin || isLocalhost) {
        throw new Error('En producción, CORS_ORIGIN solo admite orígenes HTTPS exactos y no locales.');
      }
    }
  }

  return [...new Set(origins)];
}

export function resolveJwtSecret(nodeEnv: string | undefined, configured?: string): string {
  const secret = configured?.trim();
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET es obligatorio y debe tener al menos 32 caracteres.');
  }
  if (nodeEnv === 'production' && DEMO_JWT_SECRETS.has(secret)) {
    throw new Error('Configura un JWT_SECRET único antes de iniciar en producción.');
  }
  return secret;
}

export function resolveDatabaseUrl(nodeEnv: string | undefined, configured?: string): string {
  const databaseUrl = configured?.trim();
  if (nodeEnv === 'production' && !databaseUrl) {
    throw new Error('DATABASE_URL es obligatorio en producción.');
  }
  const resolved = databaseUrl || DEVELOPMENT_DATABASE_URL;
  const parsed = new URL(resolved);
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL debe usar el protocolo postgres:// o postgresql://.');
  }
  if (nodeEnv === 'production') {
    const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const isLoopback =
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      /^127(?:\.\d{1,3}){3}$/.test(hostname) ||
      hostname === '[::1]';
    const usesDemoCredentials = parsed.username === 'nova' && parsed.password === 'nova';
    if (isLoopback || usesDemoCredentials) {
      throw new Error('DATABASE_URL no puede usar el host ni las credenciales locales de demo en producción.');
    }
  }
  return resolved;
}

export function isSwaggerEnabled(nodeEnv: string | undefined): boolean {
  return nodeEnv !== 'production';
}
