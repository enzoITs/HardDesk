// Prepara o ambiente dos testes ponta a ponta: Postgres local, banco hdti_test do zero (com seed), relógio e caixa de e-mails simulados.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ARQ_EMAILS, ARQ_RELOGIO, DB_URL, DIR_UPLOADS, RAIZ } from '../tests/e2e/ambiente';
import { resetarBanco } from './db-reset';

execFileSync('bash', ['scripts/pg.sh', 'start'], { cwd: RAIZ, stdio: 'inherit' });
await resetarBanco(DB_URL, true);
mkdirSync(dirname(ARQ_RELOGIO), { recursive: true });
rmSync(DIR_UPLOADS, { recursive: true, force: true });
writeFileSync(ARQ_RELOGIO, '2026-03-02T10:00:00Z'); // segunda 07:00 em Brasília
writeFileSync(ARQ_EMAILS, '');
console.log('e2e: banco e relógio prontos');
