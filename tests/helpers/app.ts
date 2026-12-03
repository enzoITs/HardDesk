import supertest from 'supertest';
import type { Express } from 'express';
import { criarApp } from '../../src/server/app';
import { lerConfig, type Config } from '../../src/server/lib/config';
import type { Contexto } from '../../src/server/lib/contexto';
import { criarDb } from '../../src/server/lib/db';
import { MailerMemoria } from '../../src/server/lib/email';
import { RelogioFixo } from '../../src/server/lib/relogio';
import { resetarBanco } from '../../scripts/db-reset';
import { URL_TESTE } from './db';

export const SENHA = 'Senha@123';
export const EMAILS = {
  ADM: 'admin@hdti.test', USU: 'usuario@hdti.test', USU2: 'usuario2@hdti.test', N1: 'n1@hdti.test',
  N2: 'n2@hdti.test', COO: 'coord@hdti.test', GES: 'gestor@hdti.test', GES2: 'gestor2@hdti.test',
} as const;
export const PERFIS_TODOS = ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] as const;

export interface Ambiente {
  ctx: Contexto;
  app: Express;
  relogio: RelogioFixo;
  mailer: MailerMemoria;
  encerrar: () => Promise<void>;
}

export async function criarAmbiente(over: Partial<Config> = {}, inicio = '2026-03-02T13:00:00Z'): Promise<Ambiente> {
  await resetarBanco(URL_TESTE);
  const relogio = new RelogioFixo(inicio);
  const mailer = new MailerMemoria();
  const config = { ...lerConfig({ DATABASE_URL: URL_TESTE } as NodeJS.ProcessEnv), rateLimit: null, ...over };
  const ctx: Contexto = { db: criarDb(URL_TESTE), relogio, mailer, config };
  return { ctx, app: criarApp(ctx), relogio, mailer, encerrar: () => ctx.db.destroy() };
}

/** Cliente HTTP com cookies e token CSRF automáticos. */
export class Cliente {
  agent: ReturnType<typeof supertest.agent>;
  csrf = '';
  constructor(private app: Express) {
    this.agent = supertest.agent(app);
  }
  async iniciar(): Promise<this> {
    this.csrf = (await this.agent.get('/api/csrf')).body.csrf_token;
    return this;
  }
  async login(email: string, senha = SENHA, manter = false) {
    await this.iniciar();
    const r = await this.agent.post('/api/login').set('X-CSRF-Token', this.csrf).send({ email, senha, manter_conectado: manter });
    if (r.status === 200) this.csrf = r.body.csrf_token;
    return r;
  }
  req(metodo: 'get' | 'post' | 'put' | 'patch' | 'delete', url: string, body?: unknown) {
    const r = this.agent[metodo](url).set('X-CSRF-Token', this.csrf);
    return body === undefined ? r : r.send(body as object);
  }
  get = (u: string) => this.req('get', u);
  post = (u: string, b: unknown = {}) => this.req('post', u, b);
  put = (u: string, b: unknown = {}) => this.req('put', u, b);
  patch = (u: string, b: unknown = {}) => this.req('patch', u, b);
}

export async function logado(app: Express, email: string): Promise<Cliente> {
  const c = new Cliente(app);
  const r = await c.login(email, SENHA, true); // sessão longa: os testes mexem no relógio
  if (r.status !== 200) throw new Error(`login de teste falhou para ${email}: ${r.status}`);
  return c;
}
