// Recria o schema do zero: schema.sql + migrations/*.sql + seed.sql. Seguro para rodar N vezes.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function resetarBanco(url: string, comSeed = true): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    await client.query(readFileSync(resolve(raiz, 'db/schema.sql'), 'utf8'));
    const dirMig = resolve(raiz, 'db/migrations');
    if (existsSync(dirMig)) {
      for (const f of readdirSync(dirMig).filter((n) => n.endsWith('.sql')).sort()) {
        await client.query(readFileSync(resolve(dirMig, f), 'utf8'));
      }
    }
    if (comSeed) await client.query(readFileSync(resolve(raiz, 'db/seed.sql'), 'utf8'));
  } finally {
    await client.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL ?? 'postgres://hdti@127.0.0.1:54329/hdti';
  resetarBanco(url).then(
    () => console.log(`db:reset ok (${url.replace(/\/\/.*@/, '//')})`),
    (e) => { console.error(e); process.exit(1); },
  );
}
