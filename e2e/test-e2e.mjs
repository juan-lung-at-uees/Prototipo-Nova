import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const e2eDir = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(e2eDir, '..');
const backendDir = resolve(repositoryRoot, 'backend');
const port = process.env.NOVA_TEST_DB_PORT ?? '5433';
const projectName = `comercial-nova-e2e-${randomUUID().slice(0, 8)}`;

if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  console.error('NOVA_TEST_DB_PORT debe ser un puerto entre 1 y 65535.');
  process.exit(1);
}

if (!existsSync(resolve(backendDir, 'node_modules'))) {
  console.error('Faltan dependencias del backend. Ejecuta npm ci en backend antes de continuar.');
  process.exit(1);
}

const env = {
  ...process.env,
  NOVA_TEST_DB_PORT: port,
  TEST_DATABASE_URL: `postgres://nova:nova@127.0.0.1:${port}/comercial_nova_test`,
};
const dockerCheck = spawnSync('docker', ['compose', 'version'], {
  cwd: repositoryRoot,
  env,
  stdio: 'ignore',
});

if (dockerCheck.error || dockerCheck.status !== 0) {
  console.error('Docker Compose no está disponible. Instala e inicia Docker antes de ejecutar esta suite.');
  process.exit(1);
}

const composeArgs = [
  'compose',
  '--project-name',
  projectName,
  '--profile',
  'e2e',
  '--file',
  resolve(repositoryRoot, 'docker-compose.yml'),
];

function run(command, args, options = {}) {
  const commandOptions = {
    cwd: repositoryRoot,
    env,
    stdio: 'inherit',
    ...options,
  };
  const result =
    args.length === 0
      ? spawnSync(command, commandOptions)
      : spawnSync(command, args, commandOptions);
  if (result.error) throw result.error;
  return result.status ?? 1;
}

async function waitForDatabase() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const result = spawnSync(
      'docker',
      [
        ...composeArgs,
        'exec',
        '-T',
        'db-e2e',
        'pg_isready',
        '-U',
        'nova',
        '-d',
        'comercial_nova_test',
      ],
      { cwd: repositoryRoot, env, stdio: 'ignore' },
    );
    if (result.error) throw result.error;
    if (result.status === 0) return;
    await delay(1000);
  }
  throw new Error('PostgreSQL no estuvo disponible después de 60 segundos.');
}

let testExitCode = 1;
let composeStarted = false;

try {
  const upExitCode = run('docker', [...composeArgs, 'up', '--detach', 'db-e2e']);
  composeStarted = true;
  if (upExitCode !== 0) throw new Error(`docker compose up terminó con código ${upExitCode}.`);

  await waitForDatabase();
  if (process.platform === 'win32') {
    testExitCode = run('npm.cmd run test:e2e', [], {
      cwd: backendDir,
      shell: true,
    });
  } else {
    testExitCode = run('npm', ['run', 'test:e2e'], { cwd: backendDir });
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  if (composeStarted) {
    const downExitCode = run('docker', [
      ...composeArgs,
      'down',
      '--remove-orphans',
      '--volumes',
    ]);
    if (downExitCode !== 0) {
      console.error(`docker compose down terminó con código ${downExitCode}.`);
      testExitCode = 1;
    }
  }
}

process.exitCode = testExitCode;
