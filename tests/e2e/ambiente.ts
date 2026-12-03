// Constantes compartilhadas entre a configuração do Playwright, o preparo do banco e os testes.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const PORTA = 3100;
export const URL_BASE = `http://localhost:${PORTA}`;
export const DB_URL = process.env.DATABASE_URL_TEST ?? 'postgres://hdti@127.0.0.1:54329/hdti_test';
export const ARQ_RELOGIO = resolve(RAIZ, '.pg/e2e/relogio.txt');
export const ARQ_EMAILS = resolve(RAIZ, '.pg/e2e/emails.jsonl');
export const DIR_UPLOADS = resolve(RAIZ, '.pg/e2e/uploads');
export const SENHA = 'Senha@123';
export const USUARIOS = {
  adm: 'admin@hdti.test', usu: 'usuario@hdti.test', usu2: 'usuario2@hdti.test', n1: 'n1@hdti.test', n2: 'n2@hdti.test',
  coo: 'coord@hdti.test', ges: 'gestor@hdti.test', ges2: 'gestor2@hdti.test',
} as const;
