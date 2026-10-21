import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

declare global {
  var __mymaicPgPool: Pool | undefined;
}

function getDatabaseUrl() {
  return process.env.DATABASE_URL?.trim() || '';
}

export function isDatabaseConfigured() {
  return getDatabaseUrl().length > 0;
}

function createPool() {
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not configured. Create .env.local from .env.local.example and set your local PostgreSQL connection string.',
    );
  }

  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
  });
}

export function getPool() {
  if (!globalThis.__mymaicPgPool) {
    globalThis.__mymaicPgPool = createPool();
  }

  return globalThis.__mymaicPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
) {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(callback: (client: PoolClient) => Promise<T>) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function firstRow<T extends QueryResultRow>(result: QueryResult<T>) {
  return result.rows[0] ?? null;
}