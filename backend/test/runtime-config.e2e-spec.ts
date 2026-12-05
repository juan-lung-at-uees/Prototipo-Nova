import { assertSetupDbAllowed } from '../scripts/setup-db-policy';
import {
  isSwaggerEnabled,
  resolveCorsOrigins,
  resolveDatabaseUrl,
  resolveJwtSecret,
} from '../src/config/runtime-config';

describe('runtime configuration safety', () => {
  describe('CORS', () => {
    it('requires exact HTTPS origins in production', () => {
      expect(resolveCorsOrigins('production', 'https://nova.example.com')).toEqual([
        'https://nova.example.com',
      ]);
      expect(() => resolveCorsOrigins('production')).toThrow('CORS_ORIGIN es obligatorio');
      expect(() => resolveCorsOrigins('production', '*')).toThrow('no puede incluir *');
      expect(() => resolveCorsOrigins('production', 'http://nova.example.com')).toThrow(
        'solo admite orígenes HTTPS exactos',
      );
      expect(() => resolveCorsOrigins('production', 'https://localhost:5173')).toThrow(
        'solo admite orígenes HTTPS exactos',
      );
      expect(() => resolveCorsOrigins('production', 'https://127.0.0.2')).toThrow(
        'solo admite orígenes HTTPS exactos',
      );
      expect(() => resolveCorsOrigins('production', 'https://nova.example.com/')).toThrow(
        'solo admite orígenes HTTPS exactos',
      );
    });

    it('uses local origins only outside production when none are configured', () => {
      expect(resolveCorsOrigins('development')).toContain('http://localhost:5173');
    });
  });

  describe('secrets and database URL', () => {
    it('rejects the example JWT secret in production', () => {
      expect(() =>
        resolveJwtSecret(
          'production',
          'replace-this-with-a-random-secret-of-at-least-32-chars',
        ),
      ).toThrow('JWT_SECRET único');
      expect(() => resolveJwtSecret('production', 'too-short')).toThrow(
        'al menos 32 caracteres',
      );
      expect(resolveJwtSecret('production', 'a'.repeat(32))).toBe('a'.repeat(32));
    });

    it('requires a production database URL and validates its protocol', () => {
      expect(() => resolveDatabaseUrl('production')).toThrow('DATABASE_URL es obligatorio');
      expect(() => resolveDatabaseUrl('production', 'https://db.example.com')).toThrow(
        'protocolo postgres://',
      );
      expect(() =>
        resolveDatabaseUrl('production', 'postgres://nova:nova@localhost:5432/comercial_nova'),
      ).toThrow('credenciales locales de demo');
      expect(resolveDatabaseUrl('production', 'postgres://app:secret@db.example.com/nova')).toBe(
        'postgres://app:secret@db.example.com/nova',
      );
    });
  });

  describe('database setup script policy', () => {
    const policy = {
      reset: false,
      allowDestructiveReset: undefined,
      databaseName: 'comercial_nova_test',
    };

    it('allows only explicitly declared development and test environments', () => {
      expect(() => assertSetupDbAllowed({ ...policy, nodeEnv: 'test' })).not.toThrow();
      expect(() => assertSetupDbAllowed({ ...policy, nodeEnv: 'development' })).not.toThrow();
      expect(() => assertSetupDbAllowed({ ...policy, nodeEnv: undefined })).toThrow(
        'NODE_ENV=development o NODE_ENV=test',
      );
      expect(() => assertSetupDbAllowed({ ...policy, nodeEnv: 'production' })).toThrow(
        'NODE_ENV=development o NODE_ENV=test',
      );
    });

    it('requires explicit confirmation and a dev/test database name for reset', () => {
      expect(() =>
        assertSetupDbAllowed({
          ...policy,
          nodeEnv: 'test',
          reset: true,
          allowDestructiveReset: 'true',
        }),
      ).not.toThrow();
      expect(() =>
        assertSetupDbAllowed({
          ...policy,
          nodeEnv: 'development',
          reset: true,
          databaseName: 'comercial_nova',
          allowDestructiveReset: 'true',
        }),
      ).toThrow('termine en _test o _dev');
      expect(() =>
        assertSetupDbAllowed({
          ...policy,
          nodeEnv: 'test',
          reset: true,
          allowDestructiveReset: undefined,
        }),
      ).toThrow('ALLOW_DESTRUCTIVE_DB_RESET=true');
    });
  });

  it('disables interactive Swagger documentation in production', () => {
    expect(isSwaggerEnabled('production')).toBe(false);
    expect(isSwaggerEnabled('development')).toBe(true);
  });
});
