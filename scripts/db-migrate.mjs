import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { Client } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.warn(
    '[db:migrate] DATABASE_URL is not configured; create .env.local from .env.local.example and set your local PostgreSQL connection string.',
  );
  process.exit(0);
}

async function ensureSchemaTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function loadAppliedVersions(client) {
  const result = await client.query('SELECT version FROM schema_migrations');
  return new Set(result.rows.map((row) => row.version));
}

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    await ensureSchemaTable(client);
    const applied = await loadAppliedVersions(client);
    const migrationsDir = path.join(process.cwd(), 'db', 'migrations');
    const filenames = (await fs.readdir(migrationsDir)).filter((name) => name.endsWith('.sql')).sort();

    for (const filename of filenames) {
      if (applied.has(filename)) {
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [filename]);
        await client.query('COMMIT');
        console.info(`[db:migrate] applied ${filename}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('[db:migrate] failed', error);
  process.exit(1);
});