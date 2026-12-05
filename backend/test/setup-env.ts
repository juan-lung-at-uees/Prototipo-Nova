process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://nova:nova@localhost:5432/comercial_nova_test';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'nova-test-secret-at-least-thirty-two-characters';
process.env.JWT_EXPIRES_IN = '1h';
