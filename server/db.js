import { neon } from '@neondatabase/serverless';

/*
 * DATABASE_URL=local       -> local dummy Postgres (PGlite), data saved in ./.local-db
 * DATABASE_URL=local:memory -> local dummy Postgres in memory (wiped on every restart)
 * DATABASE_URL=postgres://… -> Neon (production)
 * The local DB is never used on Vercel.
 */
const url = process.env.DATABASE_URL || '';
const useLocal = !process.env.VERCEL && (url === '' || url.startsWith('local'));

let _run;

async function localRunner() {
  // Variable specifier so Vercel's bundler never ships PGlite to production.
  const pkg = '@electric-sql/pglite';
  const { PGlite } = await import(/* @vite-ignore */ pkg);
  const { readFile } = await import('node:fs/promises');
  const dir = url === 'local:memory' ? undefined : process.env.LOCAL_DB_DIR || './.local-db';
  const db = new PGlite(dir);
  await db.exec(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log(`\x1b[35m[db]\x1b[0m Using LOCAL dummy Postgres (${dir || 'in-memory'}), not Neon`);
  return async (text, params) => (await db.query(text, params)).rows;
}

function client() {
  if (!_run) {
    if (useLocal) {
      const ready = localRunner();
      ready.catch(() => (_run = null));
      _run = async (text, params) => (await ready)(text, params);
    } else {
      const sql = neon(url);
      _run = (text, params) => sql.query(text, params);
    }
  }
  return _run;
}

/** Run a parameterised query and return all rows. */
export async function query(text, params = []) {
  return client()(text, params);
}

/** Run a query and return the first row (or null). */
export async function one(text, params = []) {
  const rows = await query(text, params);
  return rows[0] ?? null;
}
