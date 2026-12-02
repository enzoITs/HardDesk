import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { Cliente, criarAmbiente, EMAILS, SENHA, type Ambiente } from '../helpers/app';

let amb: Ambiente;
beforeAll(async () => { amb = await criarAmbiente(); });
afterAll(async () => { await amb.encerrar(); });

describe('login', () => {
  it('login correto devolve usuário sem senha/hash', async () => {
    const c = new Cliente(amb.app);
    const r = await c.login(EMAILS.ADM);
    expect(r.status).toBe(200);
    expect(r.body.usuario.perfil).toBe('ADM');
    expect(JSON.stringify(r.body)).not.toMatch(/hash|\$2b\$|senha_hash/);
  });
  it('senha errada e e-mail inexistente têm a mesma resposta', async () => {
    const a = await new Cliente(amb.app).login(EMAILS.USU, 'Errada@999');
    const b = await new Cliente(amb.app).login('naoexiste@hdti.test', 'Errada@999');
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });
  it('e-mail é comparado sem diferença de maiúsculas', async () => {
    expect((await new Cliente(amb.app).login('ADMIN@HDTI.TEST')).status).toBe(200);
  });
  it('senhas do seed são bcrypt com custo 12 (RNF01)', async () => {
    const r = await amb.ctx.db('usuario').select('senha_hash');
    for (const u of r) expect(bcrypt.getRounds(u.senha_hash)).toBe(12);
  });
  it('5ª falha bloqueia por 15 min; libera depois (relógio avançado); mensagem não revela o bloqueio', async () => {
    const email = EMAILS.N1;
    const respostas = [];
    for (let i = 0; i < 5; i++) respostas.push(await new Cliente(amb.app).login(email, 'Errada@999'));
    expect(respostas.every((r) => r.status === 401)).toBe(true);
    const bloqueada = await new Cliente(amb.app).login(email, SENHA); // senha correta, mas bloqueado
    expect(bloqueada.status).toBe(401);
    expect(bloqueada.body).toEqual(respostas[0].body);
    amb.relogio.avancarMinutos(14);
    expect((await new Cliente(amb.app).login(email, SENHA)).status).toBe(401);
    amb.relogio.avancarMinutos(2);
    expect((await new Cliente(amb.app).login(email, SENHA)).status).toBe(200);
  });
  it('4 falhas seguidas de sucesso zeram o contador', async () => {
    for (let i = 0; i < 4; i++) await new Cliente(amb.app).login(EMAILS.N2, 'Errada@999');
    expect((await new Cliente(amb.app).login(EMAILS.N2)).status).toBe(200);
    for (let i = 0; i < 4; i++) await new Cliente(amb.app).login(EMAILS.N2, 'Errada@999');
    expect((await new Cliente(amb.app).login(EMAILS.N2)).status).toBe(200);
  });
  it('usuário inativo não entra', async () => {
    await amb.ctx.db('usuario').where({ matricula: '1008' }).update({ status_usuario: 'INATIVO' });
    expect((await new Cliente(amb.app).login(EMAILS.GES2)).status).toBe(401);
    await amb.ctx.db('usuario').where({ matricula: '1008' }).update({ status_usuario: 'ATIVO' });
  });
  it('logout encerra a sessão', async () => {
    const c = new Cliente(amb.app);
    await c.login(EMAILS.COO);
    expect((await c.get('/api/me')).status).toBe(200);
    expect((await c.post('/api/logout')).status).toBe(204);
    expect((await c.get('/api/me')).status).toBe(401);
  });
  it('trocar senha exige a atual e senha forte; encerra as outras sessões', async () => {
    const a = new Cliente(amb.app); await a.login(EMAILS.GES);
    const b = new Cliente(amb.app); await b.login(EMAILS.GES);
    expect((await a.post('/api/trocar-senha', { senha_atual: 'Errada@1', nova_senha: 'Nova@12345' })).status).toBe(400);
    expect((await a.post('/api/trocar-senha', { senha_atual: SENHA, nova_senha: 'curta' })).status).toBe(400);
    expect((await a.post('/api/trocar-senha', { senha_atual: SENHA, nova_senha: 'Nova@12345' })).status).toBe(204);
    expect((await a.get('/api/me')).status).toBe(200);
    expect((await b.get('/api/me')).status).toBe(401);
    expect((await new Cliente(amb.app).login(EMAILS.GES, 'Nova@12345')).status).toBe(200);
  });
});
