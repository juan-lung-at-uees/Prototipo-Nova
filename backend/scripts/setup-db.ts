import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import * as bcrypt from 'bcryptjs';
import { assertSetupDbAllowed } from './setup-db-policy';

function loadEnvFile() {
  const envPath = join(__dirname, '..', '.env');
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, 'utf8').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

async function ensureDatabase(url: string) {
  const parsed = new URL(url);
  const database = parsed.pathname.replace(/^\//, '');
  const maintenanceUrl = new URL(url);
  maintenanceUrl.pathname = '/postgres';

  const admin = new Client({ connectionString: maintenanceUrl.toString() });
  await admin.connect();
  try {
    const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (found.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${database.replace(/"/g, '""')}"`);
      console.log(`Base de datos creada: ${database}`);
    }
  } finally {
    await admin.end();
  }
}

async function seed(client: Client) {
  const adminHash = await bcrypt.hash('admin123', 10);
  const operarioHash = await bcrypt.hash('operario123', 10);

  await client.query(
    `INSERT INTO users (id, username, password_hash, full_name, role)
     VALUES ($1, $2, $3, $4, 'ADMINISTRADOR')
     ON CONFLICT (username) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           full_name = EXCLUDED.full_name,
           role = EXCLUDED.role`,
    ['00000000-0000-4000-8000-000000000001', 'admin', adminHash, 'Ana Torres'],
  );

  await client.query(
    `INSERT INTO users (id, username, password_hash, full_name, role)
     VALUES ($1, $2, $3, $4, 'OPERARIO')
     ON CONFLICT (username) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           full_name = EXCLUDED.full_name,
           role = EXCLUDED.role`,
    ['00000000-0000-4000-8000-000000000002', 'operario', operarioHash, 'Luis Mera'],
  );

  const products: Array<[string, string, string, number, number]> = [
    ['NOVA-001', 'Notebook Nova Air 14"', 'Ryzen 7, 16 GB RAM, SSD 512 GB, pantalla 2.8K.', 899.0, 12],
    ['NOVA-002', 'Mouse inalámbrico Nova Click', 'Silencioso, 2.4 GHz + Bluetooth, batería recargable.', 24.9, 40],
    ['NOVA-003', 'Teclado mecánico Nova Keys 75', 'Switches táctiles, hot-swap y RGB blanco.', 89.5, 15],
    ['NOVA-004', 'Monitor Nova View 27" QHD', 'IPS 165 Hz, USB-C 65 W, altura ajustable.', 329.0, 12],
    ['NOVA-005', 'Audífonos Nova Pods Pro', 'Cancelación activa, estuche de carga, 30 h.', 59.9, 24],
    ['NOVA-006', 'Webcam Nova Cam Full HD', '1080p 60 fps, micrófono dual y obturador físico.', 45.0, 18],
    ['NOVA-007', 'Hub USB-C Nova Link 7 en 1', 'HDMI 4K, USB 3.0, lector SD y PD 100 W.', 39.9, 9],
    ['NOVA-008', 'SSD NVMe Nova Drive 1 TB', 'PCIe 4.0, lectura 7.000 MB/s, disipador.', 109.0, 7],
    ['NOVA-009', 'Cargador GaN Nova Charge 65 W', 'Dos puertos USB-C, plegable, carga rápida.', 34.5, 0],
    ['NOVA-010', 'Base refrigerante Nova Cool', 'Doble ventilador, 5 alturas, laptops de 15".', 29.9, 11],
  ];

  for (const [sku, name, description, price, stock] of products) {
    await client.query(
      `INSERT INTO products (sku, name, description, price, stock, version)
       VALUES ($1, $2, $3, $4, $5, 1)
       ON CONFLICT (sku) DO UPDATE
         SET name = EXCLUDED.name,
             description = EXCLUDED.description,
             price = EXCLUDED.price,
             stock = EXCLUDED.stock,
             version = products.version + 1,
             active = true,
             updated_at = now()`,
      [sku, name, description, price, stock],
    );
  }

  console.log('Datos demo listos: 2 usuarios y 10 productos.');
}

async function main() {
  loadEnvFile();
  const databaseUrl = process.env.DATABASE_URL ?? 'postgres://nova:nova@localhost:5432/comercial_nova';
  const createIfMissing = process.argv.includes('--create');
  const reset = process.argv.includes('--reset');
  const seedOnly = process.argv.includes('--seed-only');
  const databaseName = new URL(databaseUrl).pathname.replace(/^\/+/, '');

  assertSetupDbAllowed({
    nodeEnv: process.env.NODE_ENV,
    reset,
    allowDestructiveReset: process.env.ALLOW_DESTRUCTIVE_DB_RESET,
    databaseName,
  });

  if (createIfMissing) await ensureDatabase(databaseUrl);

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    if (!seedOnly) {
      const schema = readFileSync(join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
      await client.query(schema);
    }

    if (reset) {
      await client.query('TRUNCATE sale_items, sales, products, users RESTART IDENTITY CASCADE');
      console.log('Tablas vaciadas para un estado limpio.');
    }

    await seed(client);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('Error preparando la base de datos:', error.message);
  process.exit(1);
});
