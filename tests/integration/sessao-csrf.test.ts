import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { Cliente, criarAmbiente, EMAILS, logado, SENHA, type Ambiente } from '../helpers/app';

let amb: Ambiente;
beforeAll(async () => { amb = await criarAmbiente(); });
afterAll(async () => { await amb.encerrar(); });

const cookieSessao = (r: { headers: Record<string, unknown> }) =>
  ((r.headers['set-cookie'] as string[]) ?? []).find((c) => c.startsWith('hdti_sid='))!;

describe('sessão e cookie', () => {
  it('cookie é HttpOnly, SameSite=Lax e (fora de produção) sem Secure', async () => {
    const r = await new Cliente(amb.app).login(EMAILS.ADM);
    const c = cookieSessao(r);
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=Lax/i);
    expect(c).not.toMatch(/Secure/i);
  });
  it('em produção o cookie é Secure', async () => {
    const prod = await criarAmbiente({ producao: true });
    // cookies Secure não voltam por HTTP no agent: envia o double-submit à mão
    const token = 'b'.repeat(64);
    const r = await supertest(prod.app).post('/api/login').set('Cookie', `hdti_csrf=${token}`).set('X-CSRF-Token', token)
      .send({ email: EMAILS.ADM, senha: SENHA });
    expect(r.status).toBe(200);
    expect(cookieSessao(r)).toMatch(/Secure/i);
    await prod.encerrar();
  });
  it('sessão padrão dura 8 h; "manter conectado" dura 30 dias', async () => {
    await new Cliente(amb.app).login(EMAILS.ADM);
    await new Cliente(amb.app).login(EMAILS.ADM, undefined, true);
    const s = await amb.ctx.db('sessao').select('criada_em', 'expira_em').orderBy('criada_em').orderBy('expira_em');
    const horas = s.map((x) => (x.expira_em.getTime() - x.criada_em.getTime()) / 3_600_000);
    expect(horas).toContain(8);
    expect(horas).toContain(720);
  });
  it('sessão expira após 8 h', async () => {
    const c = new Cliente(amb.app);
    await c.login(EMAILS.USU);
    amb.relogio.avancarMinutos(479);
    expect((await c.get('/api/me')).status).toBe(200);
    amb.relogio.avancarMinutos(2);
    expect((await c.get('/api/me')).status).toBe(401);
  });
  it('sessão com "manter conectado" sobrevive a 8 h e expira em 30 dias', async () => {
    const c = new Cliente(amb.app);
    await c.login(EMAILS.USU2, undefined, true);
    amb.relogio.avancarHoras(24 * 29);
    expect((await c.get('/api/me')).status).toBe(200);
    amb.relogio.avancarHoras(25);
    expect((await c.get('/api/me')).status).toBe(401);
  });
  it('cookie de sessão forjado é ignorado', async () => {
    const r = await new Cliente(amb.app).agent.get('/api/me').set('Cookie', `hdti_sid=${'a'.repeat(64)}`);
    expect(r.status).toBe(401);
  });
});

describe('CSRF', () => {
  it('mutação autenticada sem token CSRF -> 403', async () => {
    const c = await logado(amb.app, EMAILS.ADM);
    const r = await c.agent.post('/api/setores').send({ nome_setor: 'Novo', sigla_setor: 'NOV', filial: 'Matriz' });
    expect(r.status).toBe(403);
  });
  it('mutação autenticada com token errado -> 403', async () => {
    const c = await logado(amb.app, EMAILS.ADM);
    const r = await c.agent.post('/api/setores').set('X-CSRF-Token', 'x'.repeat(64)).send({ nome_setor: 'Novo', sigla_setor: 'NOV', filial: 'Matriz' });
    expect(r.status).toBe(403);
  });
  it('login sem token CSRF -> 403', async () => {
    const r = await new Cliente(amb.app).agent.post('/api/login').send({ email: EMAILS.ADM, senha: 'Senha@123' });
    expect(r.status).toBe(403);
  });
  it('GET não exige token', async () => {
    const c = await logado(amb.app, EMAILS.ADM);
    expect((await c.agent.get('/api/setores')).status).toBe(200);
  });
});

describe('rate limit em login e recuperação (§7)', () => {
  it('excede o limite -> 429', async () => {
    const rl = await criarAmbiente({ rateLimit: { janelaMs: 60_000, max: 3 } });
    const c = await new Cliente(rl.app).iniciar();
    const codigos: number[] = [];
    for (let i = 0; i < 5; i++) codigos.push((await c.post('/api/recuperacao', { email: 'x@x.test' })).status);
    expect(codigos).toEqual([202, 202, 202, 429, 429]);
    rl.relogio.avancarMinutos(2);
    expect((await c.post('/api/recuperacao', { email: 'x@x.test' })).status).toBe(202);
    await rl.encerrar();
  });
});
