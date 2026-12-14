// Usage: npm run migrate   (reads DATABASE_URL from .env)
// With DATABASE_URL=local the local dummy DB creates its tables automatically.
import { readFile } from 'node:fs/promises';
import { query } from '../server/db.js';

const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
const statements = schema
  .split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
  .split(';').map((s) => s.trim()).filter(Boolean);

for (const stmt of statements) await query(stmt);
console.log(`Migration done (${statements.length} statements).`);
