import { execSync } from 'node:child_process';
import { join } from 'node:path';

export default function globalSetup() {
  const root = join(__dirname, '..');
  execSync('npx ts-node scripts/setup-db.ts --create --reset', {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ?? 'postgres://nova:nova@localhost:5432/comercial_nova_test',
      ALLOW_DESTRUCTIVE_DB_RESET: 'true',
    },
  });
}
