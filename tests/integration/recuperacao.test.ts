import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cliente, criarAmbiente, EMAILS, SENHA, type Ambiente } from '../helpers/app';

let amb: Ambiente;
beforeAll(async () => { amb = await criarAmbiente(); });
afterAll(async () => { await amb.encerrar(); });

const tokenDoEmail = () => /recuperar\/([\w-]+)/.exec(amb.mailer.ultimo()!.texto)![1];
async function solicitar(email: string) {
  const c = await new Cliente(amb.app).iniciar();
  return { c, r: await c.post('/api/recuperacao', { email }) };
}

describe('recuperação de senha (T01)', () => {
  it('resposta é igual para e-mail existente e inexistente; só o existente recebe e-mail', async () => {
    const a = await solicitar(EMAILS.USU);
    const antes = amb.mailer.enviados.length;
    const b = await solicitar('ninguem@hdti.test');
    expect(a.r.status).toBe(202);
    expect(b.r.status).toBe(202);
    expect(a.r.body).toEqual(b.r.body);
    expect(amb.mailer.enviados.length).toBe(antes);
    expect(amb.mailer.enviados.length).toBeGreaterThan(0);
  });
  it('guarda apenas o SHA-256 do token', async () => {
    await solicitar(EMAILS.USU);
    const token = tokenDoEmail();
    const linhas = await amb.ctx.db('token_recuperacao').select('hash_token');
    expect(linhas.map((l) => l.hash_token)).toContain(createHash('sha256').update(token).digest('hex'));
    expect(linhas.map((l) => l.hash_token)).not.toContain(token);
  });
  it('redefine a senha, token é de uso único e a senha antiga deixa de valer', async () => {
    await solicitar(EMAILS.USU2);
    const token = tokenDoEmail();
    const c = await new Cliente(amb.app).iniciar();
    expect((await c.post(`/api/recuperacao/${token}`, { nova_senha: 'Outra@12345' })).status).toBe(204);
    expect((await c.post(`/api/recuperacao/${token}`, { nova_senha: 'Outra@99999' })).status).toBe(400);
    expect((await new Cliente(amb.app).login(EMAILS.USU2, SENHA)).status).toBe(401);
    expect((await new Cliente(amb.app).login(EMAILS.USU2, 'Outra@12345')).status).toBe(200);
  });
  it('expira em 1 hora', async () => {
    await solicitar(EMAILS.N1);
    const token = tokenDoEmail();
    amb.relogio.avancarMinutos(61);
    const c = await new Cliente(amb.app).iniciar();
    expect((await c.post(`/api/recuperacao/${token}`, { nova_senha: 'Outra@12345' })).status).toBe(400);
  });
  it('vale até 59 min e rejeita senha fraca sem consumir o token', async () => {
    await solicitar(EMAILS.N2);
    const token = tokenDoEmail();
    amb.relogio.avancarMinutos(59);
    const c = await new Cliente(amb.app).iniciar();
    expect((await c.post(`/api/recuperacao/${token}`, { nova_senha: 'fraca' })).status).toBe(400);
    expect((await c.post(`/api/recuperacao/${token}`, { nova_senha: 'Outra@12345' })).status).toBe(204);
  });
  it('token inventado é rejeitado', async () => {
    const c = await new Cliente(amb.app).iniciar();
    expect((await c.post('/api/recuperacao/abc123', { nova_senha: 'Outra@12345' })).status).toBe(400);
  });
  it('redefinir limpa bloqueio de login', async () => {
    for (let i = 0; i < 5; i++) await new Cliente(amb.app).login(EMAILS.COO, 'Errada@999');
    await solicitar(EMAILS.COO);
    const c = await new Cliente(amb.app).iniciar();
    await c.post(`/api/recuperacao/${tokenDoEmail()}`, { nova_senha: 'Outra@12345' });
    expect((await new Cliente(amb.app).login(EMAILS.COO, 'Outra@12345')).status).toBe(200);
  });
});
